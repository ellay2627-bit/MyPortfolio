import { RichContentBlock } from '../types/cms';

export type ImagePairBlock = Extract<RichContentBlock, { type: 'image_pair' }>;
export type ImageRowColumns = 2 | 3 | 4;

export interface ImageRowItem {
  id: string;
  src: string;
  caption?: string;
}

export function makeImageRowItemId(index: number): string {
  return `img-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 5)}`;
}

/** Resolve active column preset (2 | 3 | 4) with backward-compatible default of 2 */
export function getImageRowColumns(block: ImagePairBlock): ImageRowColumns {
  if (block.columns === 3 || block.columns === 4 || block.columns === 2) {
    return block.columns;
  }
  if (Array.isArray(block.items)) {
    if (block.items.length >= 4) return 4;
    if (block.items.length === 3) return 3;
  }
  return 2;
}

/** Normalize legacy leftSrc/rightSrc blocks and new items[] blocks into one ordered list */
export function getImageRowItems(block: ImagePairBlock): ImageRowItem[] {
  const columns = getImageRowColumns(block);
  const raw: ImageRowItem[] =
    Array.isArray(block.items) && block.items.length > 0
      ? block.items.map((it, i) => ({
          id: it.id || `${block.id}-item-${i}`,
          src: it.src || '',
          caption: it.caption || '',
        }))
      : [
          {
            id: `${block.id}-left`,
            src: block.leftSrc || '',
            caption: block.leftCaption || '',
          },
          {
            id: `${block.id}-right`,
            src: block.rightSrc || '',
            caption: block.rightCaption || '',
          },
        ];

  const next = raw.slice(0, columns);
  while (next.length < columns) {
    next.push({
      id: `${block.id}-slot-${next.length}`,
      src: '',
      caption: '',
    });
  }
  return next;
}

/** Build a synchronized patch keeping legacy left/right fields in sync with items[0..1] */
export function buildImageRowPatch(
  columns: ImageRowColumns,
  items: ImageRowItem[]
): Partial<ImagePairBlock> {
  const normalized = items.slice(0, columns);
  return {
    columns,
    items: normalized,
    leftSrc: normalized[0]?.src || '',
    leftCaption: normalized[0]?.caption || '',
    rightSrc: normalized[1]?.src || '',
    rightCaption: normalized[1]?.caption || '',
  };
}
