import type { BlockObjectResponse, RichTextItemResponse } from '@notionhq/client/build/src/api-endpoints';

function richTextToPlainText(richText: RichTextItemResponse[]): string {
  return richText.map((item): string => item.plain_text).join('').trim();
}

function stringifyCells(cells: RichTextItemResponse[][]): string {
  const joined = cells
    .map((cell): string => richTextToPlainText(cell))
    .map((cell): string => (cell.length === 0 ? ' ' : cell));

  return `| ${joined.join(' | ')} |`;
}

function blockToText(block: BlockObjectResponse): string {
  switch (block.type) {
    case 'heading_1':
      return `# ${richTextToPlainText(block.heading_1.rich_text)}`;
    case 'heading_2':
      return `## ${richTextToPlainText(block.heading_2.rich_text)}`;
    case 'heading_3':
      return `### ${richTextToPlainText(block.heading_3.rich_text)}`;
    case 'paragraph':
      return richTextToPlainText(block.paragraph.rich_text);
    case 'bulleted_list_item':
      return `- ${richTextToPlainText(block.bulleted_list_item.rich_text)}`;
    case 'numbered_list_item':
      return `1. ${richTextToPlainText(block.numbered_list_item.rich_text)}`;
    case 'to_do': {
      const prefix = block.to_do.checked ? '- [x]' : '- [ ]';
      return `${prefix} ${richTextToPlainText(block.to_do.rich_text)}`;
    }
    case 'toggle':
      return `## ${richTextToPlainText(block.toggle.rich_text)}`;
    case 'callout':
      return `> ${richTextToPlainText(block.callout.rich_text)}`;
    case 'code': {
      const language = block.code.language;
      const code = richTextToPlainText(block.code.rich_text);
      return `\`\`\`${language}\n${code}\n\`\`\``;
    }
    case 'divider':
      return '---';
    case 'table_row':
      return stringifyCells(block.table_row.cells);
    case 'image': {
      const caption = richTextToPlainText(block.image.caption);
      return `[Image: ${caption.length > 0 ? caption : 'No caption'}]`;
    }
    case 'quote':
      return `> ${richTextToPlainText(block.quote.rich_text)}`;
    case 'child_page':
      return '';
    default:
      return '';
  }
}

export function blocksToText(blocks: BlockObjectResponse[]): string {
  const lines = blocks
    .map((block): string => blockToText(block))
    .map((line): string => line.trim())
    .filter((line): boolean => line.length > 0);

  return lines.join('\n\n');
}
