import type { Request, Response } from "express";
import { startupDirectoryQuerySchema } from "@bidbridge/shared";
import { DirectoryService } from "./directory.service.js";
import { parseOrThrow } from "../utils/validate.js";

export class DirectoryController {
  static async list(req: Request, res: Response) {
    const query = parseOrThrow(startupDirectoryQuerySchema, req.query);
    const result = await DirectoryService.searchStartups(query);
    return res.status(200).json(result);
  }
}
