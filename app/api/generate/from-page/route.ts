import fs from 'fs';
import path from 'path';
import { APIErrorCode } from '@notionhq/client';
import { NextResponse } from 'next/server';
import { blocksToText } from '@/lib/blocks-to-text';
import { generateSlides, isClaudeUnauthorizedError } from '@/lib/claude';
import { fetchBlocks, fetchPage, mapNotionErrorCode } from '@/lib/notion';

interface GenerateFromPageRequestBody {
  notionToken?: string;
  claudeApiKey?: string;
  pageId?: string;
}

interface GenerateFromPageSuccessResponse {
  html: string;
  pageTitle: string;
  slideCount?: number;
}

interface GenerateFromPageErrorResponse {
  error: string;
  code: string;
}

const GENERATION_TIMEOUT_MS = 120_000;

class AppError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function extractSlideCount(html: string): number | undefined {
  const matches = html.match(/class=["'][^"']*\bslide\b[^"']*["']/gi);
  if (!matches || matches.length === 0) {
    return undefined;
  }

  return matches.length;
}

function jsonError(error: AppError): NextResponse<GenerateFromPageErrorResponse> {
  return NextResponse.json(
    {
      error: error.message,
      code: error.code
    },
    { status: error.status }
  );
}

function validateRequestBody(body: GenerateFromPageRequestBody): {
  notionToken: string;
  claudeApiKey: string;
  pageId: string;
} {
  const notionToken = body.notionToken?.trim() ?? '';
  const claudeApiKey = body.claudeApiKey?.trim() ?? '';
  const pageId = body.pageId?.trim() ?? '';

  if (!notionToken) {
    throw new AppError('Notion token is required.', 'NOTION_UNAUTHORIZED', 401);
  }

  if (!claudeApiKey) {
    throw new AppError('Claude API key is required.', 'CLAUDE_ERROR', 400);
  }

  if (!pageId) {
    throw new AppError('A page selection is required.', 'NOTION_NOT_FOUND', 400);
  }

  return { notionToken, claudeApiKey, pageId };
}

async function readSkillFile(): Promise<string> {
  const skillPath = path.join(process.cwd(), 'skills', 'SKILL.md');
  return fs.promises.readFile(skillPath, 'utf8');
}

async function withTimeout<T>(promise: Promise<T>, ms: number, timeoutError: AppError): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<T>((_, reject): void => {
    timeoutHandle = setTimeout((): void => {
      reject(timeoutError);
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

export async function POST(
  request: Request
): Promise<NextResponse<GenerateFromPageSuccessResponse | GenerateFromPageErrorResponse>> {
  try {
    const body = (await request.json()) as GenerateFromPageRequestBody;
    const { notionToken, claudeApiKey, pageId } = validateRequestBody(body);

    const generationTimeout = new AppError(
      'Generation timed out. Please retry or select a smaller page.',
      'GENERATION_TIMEOUT',
      504
    );

    const page = await withTimeout(fetchPage(pageId, notionToken), GENERATION_TIMEOUT_MS, generationTimeout);
    const blocks = await withTimeout(fetchBlocks(pageId, notionToken), GENERATION_TIMEOUT_MS, generationTimeout);

    if (blocks.length === 0) {
      throw new AppError('This page has no content to convert.', 'EMPTY_PAGE', 400);
    }

    const content = blocksToText(blocks).trim();
    if (content.length === 0) {
      throw new AppError('This page has no content to convert.', 'EMPTY_PAGE', 400);
    }

    const skill = await readSkillFile();

    let html: string;
    try {
      html = await withTimeout(
        generateSlides(skill, page.title, page.lastEdited, content, claudeApiKey),
        GENERATION_TIMEOUT_MS,
        generationTimeout
      );
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      if (error instanceof Error && error.message === 'INVALID_HTML') {
        throw new AppError('Claude returned an unexpected response. Try again.', 'INVALID_HTML', 502);
      }

      if (isClaudeUnauthorizedError(error)) {
        throw new AppError('Claude API key is invalid.', 'CLAUDE_UNAUTHORIZED', 401);
      }

      throw new AppError('Slide generation failed. Check your Claude API key and try again.', 'CLAUDE_ERROR', 502);
    }

    const response: GenerateFromPageSuccessResponse = {
      html,
      pageTitle: page.title,
      slideCount: extractSlideCount(html)
    };

    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error);
    }

    const notionCode = mapNotionErrorCode(error);
    if (notionCode === APIErrorCode.Unauthorized || notionCode === APIErrorCode.RestrictedResource) {
      return jsonError(new AppError('Notion token is invalid or inaccessible.', 'NOTION_UNAUTHORIZED', 401));
    }

    if (notionCode === APIErrorCode.ObjectNotFound) {
      return jsonError(
        new AppError('Page not found. It may have been removed or unshared.', 'NOTION_NOT_FOUND', 404)
      );
    }

    return jsonError(new AppError('Unexpected server error while generating slides.', 'INTERNAL_ERROR', 500));
  }
}
