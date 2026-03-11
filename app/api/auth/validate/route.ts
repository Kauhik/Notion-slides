import { APIErrorCode } from '@notionhq/client';
import { NextResponse } from 'next/server';
import { isClaudeUnauthorizedError, validateClaudeKey } from '@/lib/claude';
import { mapNotionErrorCode, validateNotionToken } from '@/lib/notion';

interface ValidateAuthRequestBody {
  notionToken?: string;
  claudeApiKey?: string;
}

interface ValidateAuthSuccessResponse {
  notion: {
    workspaceName: string;
    botId: string;
    botName: string;
  };
  claude: {
    ok: true;
  };
}

interface ValidateAuthErrorResponse {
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

function jsonError(error: AppError): NextResponse<ValidateAuthErrorResponse> {
  return NextResponse.json(
    {
      error: error.message,
      code: error.code
    },
    { status: error.status }
  );
}

function validateRequestBody(body: ValidateAuthRequestBody): {
  notionToken: string;
  claudeApiKey: string;
} {
  const notionToken = body.notionToken?.trim() ?? '';
  const claudeApiKey = body.claudeApiKey?.trim() ?? '';

  if (!notionToken) {
    throw new AppError('Notion token is required.', 'NOTION_UNAUTHORIZED', 401);
  }

  if (!claudeApiKey) {
    throw new AppError('Claude API key is required.', 'CLAUDE_UNAUTHORIZED', 401);
  }

  return { notionToken, claudeApiKey };
}

export async function POST(
  request: Request
): Promise<NextResponse<ValidateAuthSuccessResponse | ValidateAuthErrorResponse>> {
  try {
    const body = (await request.json()) as ValidateAuthRequestBody;
    const { notionToken, claudeApiKey } = validateRequestBody(body);

    const notion = await validateNotionToken(notionToken);

    try {
      await validateClaudeKey(claudeApiKey);
    } catch (error) {
      if (isClaudeUnauthorizedError(error)) {
        throw new AppError('Claude API key is invalid.', 'CLAUDE_UNAUTHORIZED', 401);
      }

      throw new AppError('Unable to validate Claude API key right now. Try again.', 'VALIDATION_FAILED', 502);
    }

    const response: ValidateAuthSuccessResponse = {
      notion,
      claude: {
        ok: true
      }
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

    return jsonError(new AppError('Unable to validate credentials right now. Try again.', 'VALIDATION_FAILED', 500));
  }
}
