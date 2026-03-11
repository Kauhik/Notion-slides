import { APIErrorCode } from '@notionhq/client';
import { NextResponse } from 'next/server';
import { listAccessiblePages, mapNotionErrorCode } from '@/lib/notion';

interface ListPagesRequestBody {
  notionToken?: string;
  query?: string;
  cursor?: string;
  pageSize?: number;
}

interface ListPagesSuccessResponse {
  items: Array<{
    id: string;
    title: string;
    lastEdited: string;
    url: string;
    parentType: string;
    icon?: string;
  }>;
  nextCursor: string | null;
  hasMore: boolean;
}

interface ListPagesErrorResponse {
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

function jsonError(error: AppError): NextResponse<ListPagesErrorResponse> {
  return NextResponse.json(
    {
      error: error.message,
      code: error.code
    },
    { status: error.status }
  );
}

function validateRequestBody(body: ListPagesRequestBody): {
  notionToken: string;
  query?: string;
  cursor?: string;
  pageSize?: number;
} {
  const notionToken = body.notionToken?.trim() ?? '';

  if (!notionToken) {
    throw new AppError('Notion token is required.', 'NOTION_UNAUTHORIZED', 401);
  }

  return {
    notionToken,
    query: body.query,
    cursor: body.cursor,
    pageSize: body.pageSize
  };
}

export async function POST(
  request: Request
): Promise<NextResponse<ListPagesSuccessResponse | ListPagesErrorResponse>> {
  try {
    const body = (await request.json()) as ListPagesRequestBody;
    const { notionToken, query, cursor, pageSize } = validateRequestBody(body);

    const result = await listAccessiblePages(notionToken, {
      query,
      cursor,
      pageSize
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AppError) {
      return jsonError(error);
    }

    const notionCode = mapNotionErrorCode(error);
    if (notionCode === APIErrorCode.Unauthorized || notionCode === APIErrorCode.RestrictedResource) {
      return jsonError(new AppError('Notion token is invalid or inaccessible.', 'NOTION_UNAUTHORIZED', 401));
    }

    return jsonError(new AppError('Unable to load pages from Notion.', 'NOTION_SEARCH_FAILED', 502));
  }
}
