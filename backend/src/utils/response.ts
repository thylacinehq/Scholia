import { Response } from 'express';
import { ApiResponse } from '../types';

export const ok = <T>(res: Response, data: T, message?: string) => {
  const body: ApiResponse<T> = { success: true, data };
  if (message) body.message = message;
  return res.status(200).json(body);
};

export const created = <T>(res: Response, data: T, message?: string) => {
  const body: ApiResponse<T> = { success: true, data };
  if (message) body.message = message;
  return res.status(201).json(body);
};

export const noContent = (res: Response) => res.status(204).send();

export const badRequest = (res: Response, error: string) =>
  res.status(400).json({ success: false, error });

export const unauthorized = (res: Response, error = 'Unauthorized') =>
  res.status(401).json({ success: false, error });

export const forbidden = (res: Response, error = 'Forbidden') =>
  res.status(403).json({ success: false, error });

export const notFound = (res: Response, error = 'Not found') =>
  res.status(404).json({ success: false, error });

export const conflict = (res: Response, error: string) =>
  res.status(409).json({ success: false, error });

export const serverError = (res: Response, error = 'Internal server error') =>
  res.status(500).json({ success: false, error });
