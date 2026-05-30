import os
import io


def parse_file(path: str, file_type: str) -> str:
    file_type = file_type.lower().lstrip(".")

    if file_type == "pdf":
        return _parse_pdf(path)
    elif file_type == "docx":
        return _parse_docx(path)
    elif file_type in ("xlsx", "xls"):
        return _parse_xlsx(path)
    elif file_type == "csv":
        return _parse_csv(path)
    elif file_type == "txt":
        return _parse_txt(path)
    else:
        raise ValueError(f"Unsupported file type: {file_type}")


def _parse_pdf(path: str) -> str:
    import pdfplumber
    texts = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                texts.append(text)
    return "\n\n".join(texts)


def _parse_docx(path: str) -> str:
    from docx import Document
    doc = Document(path)
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    return "\n\n".join(paragraphs)


def _parse_xlsx(path: str) -> str:
    import pandas as pd
    xl = pd.ExcelFile(path)
    parts = []
    for sheet in xl.sheet_names:
        df = xl.parse(sheet)
        parts.append(f"=== Sheet: {sheet} ===\n{df.to_csv(index=False)}")
    return "\n\n".join(parts)


def _parse_csv(path: str) -> str:
    import pandas as pd
    df = pd.read_csv(path)
    return df.to_csv(index=False)


def _parse_txt(path: str) -> str:
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return f.read()
