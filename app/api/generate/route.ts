import fs from 'fs';
import path from 'path';
import { APIErrorCode } from '@notionhq/client';
import { NextResponse } from 'next/server';
import { blocksToText } from '@/lib/blocks-to-text';
import { generateSlides } from '@/lib/claude';
import { extractPageId, fetchBlocks, fetchPage, mapNotionErrorCode } from '@/lib/notion';

interface GenerateRequestBody {
  notionUrl?: string;
  notionToken?: string;
  claudeApiKey?: string;
}

interface GenerateSuccessResponse {
  html: string;
  pageTitle: string;
  slideCount?: number;
}

interface GenerateErrorResponse {
  error: string;
  code: string;
}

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

function jsonError(error: AppError): NextResponse<GenerateErrorResponse> {
  return NextResponse.json(
    {
      error: error.message,
      code: error.code
    },
    { status: error.status }
  );
}

function validateRequestBody(body: GenerateRequestBody): {
  notionUrl: string;
  notionToken: string;
  claudeApiKey: string;
} {
  const notionUrl = body.notionUrl?.trim() ?? '';
  const notionToken = body.notionToken?.trim() ?? '';
  const claudeApiKey = body.claudeApiKey?.trim() ?? '';

  if (!notionUrl) {
    throw new AppError('Please paste a valid Notion page URL (e.g. notion.so/...).', 'INVALID_URL', 400);
  }

  if (!notionToken) {
    throw new AppError(
      "Notion token is required. Ensure your page is shared with your integration.",
      'NOTION_UNAUTHORIZED',
      401
    );
  }

  if (!claudeApiKey) {
    throw new AppError('Slide generation failed. Check your Claude API key and try again.', 'CLAUDE_ERROR', 400);
  }

  return { notionUrl, notionToken, claudeApiKey };
}

async function readSkillFile(): Promise<string> {
  const skillPath = path.join(process.cwd(), 'skills', 'SKILL.md');
  return fs.promises.readFile(skillPath, 'utf8');
}

export async function POST(request: Request): Promise<NextResponse<GenerateSuccessResponse | GenerateErrorResponse>> {
  try {
    const body = (await request.json()) as GenerateRequestBody;
    const { notionUrl, notionToken, claudeApiKey } = validateRequestBody(body);

    let pageId: string;
    try {
      pageId = extractPageId(notionUrl);
    } catch {
      throw new AppError(
        'Please paste a valid Notion page URL (e.g. notion.so/...).',
        'INVALID_URL',
        400
      );
    }

    const page = await fetchPage(pageId, notionToken);
    const blocks = await fetchBlocks(pageId, notionToken);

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
      html = await generateSlides(skill, page.title, page.lastEdited, content, claudeApiKey);
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_HTML') {
        throw new AppError('Claude returned an unexpected response. Try again.', 'INVALID_HTML', 502);
      }

      throw new AppError('Slide generation failed. Check your Claude API key and try again.', 'CLAUDE_ERROR', 502);
    }

    const response: GenerateSuccessResponse = {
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
      return jsonError(
        new AppError(
          "Notion token is invalid, or this page hasn't been shared with your integration. See setup guide.",
          'NOTION_UNAUTHORIZED',
          401
        )
      );
    }

    if (notionCode === APIErrorCode.ObjectNotFound) {
      return jsonError(
        new AppError(
          'Page not found. Check the URL and that the integration has access.',
          'NOTION_NOT_FOUND',
          404
        )
      );
    }

    return jsonError(new AppError('Unexpected server error while generating slides.', 'INTERNAL_ERROR', 500));
  }
}
