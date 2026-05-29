import fs from "fs";
import path from "path";
import { logger } from "./logger";

export async function parseFile(filePath: string, fileType: string): Promise<string> {
  const ext = fileType.toLowerCase().replace(".", "");

  if (ext === "txt") {
    return fs.readFileSync(filePath, "utf-8");
  }

  if (ext === "csv") {
    const content = fs.readFileSync(filePath, "utf-8");
    return content;
  }

  if (ext === "pdf") {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pdfModule = await import("pdf-parse") as any;
      const pdfParse = pdfModule.default ?? pdfModule;
      const buffer = fs.readFileSync(filePath);
      const data = await pdfParse(buffer);
      return data.text;
    } catch (err) {
      logger.error({ err, filePath }, "Failed to parse PDF");
      throw new Error("Failed to parse PDF file");
    }
  }

  if (ext === "docx") {
    try {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ path: filePath });
      return result.value;
    } catch (err) {
      logger.error({ err, filePath }, "Failed to parse DOCX");
      throw new Error("Failed to parse DOCX file");
    }
  }

  if (ext === "xlsx") {
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.readFile(filePath);
      const sheets: string[] = [];
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        sheets.push(`Sheet: ${sheetName}\n${csv}`);
      }
      return sheets.join("\n\n");
    } catch (err) {
      logger.error({ err, filePath }, "Failed to parse XLSX");
      throw new Error("Failed to parse XLSX file");
    }
  }

  throw new Error(`Unsupported file type: ${ext}`);
}
