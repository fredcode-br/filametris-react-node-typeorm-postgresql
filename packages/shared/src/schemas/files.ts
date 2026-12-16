import { z } from 'zod';
import { FILE_PURPOSES } from '../enums.js';

export const uploadQuerySchema = z.object({ purpose: z.enum(FILE_PURPOSES) });
export type UploadQuery = z.infer<typeof uploadQuerySchema>;

export interface StoredFileDto {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: string;
  createdAt: string;
}
