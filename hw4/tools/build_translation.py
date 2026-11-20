"""Build the Chinese question PDF from the Markdown and the six original figures."""

from html import escape
from pathlib import Path
import re

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, Frame, Image, KeepTogether, PageBreak, PageTemplate, Paragraph,
)


ROOT = Path(__file__).resolve().parents[1]
TITLE = "计算机网络作业四：题干翻译"
STEM = "Homework_4_题干翻译"
WIDTH, HEIGHT = A4
MARGIN = 45


def inline(line):
    line = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line)
    return re.sub(r"`([^`]+)`", r'<font name="Courier" size="9.3">\1</font>',
                  re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", escape(line)))


def page_marks(canvas, document):
    canvas.saveState()
    canvas.setStrokeColor(colors.HexColor("#d9dfe5"))
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN, HEIGHT - 35, WIDTH - MARGIN, HEIGHT - 35)
    canvas.setFont("CJK", 8)
    canvas.setFillColor(colors.HexColor("#65717d"))
    canvas.drawString(MARGIN, HEIGHT - 26, "计算机网络作业四 · 题干翻译")
    canvas.drawRightString(WIDTH - MARGIN, 25, str(document.page))
    canvas.restoreState()


def build():
    fonts = Path(r"C:\Windows\Fonts")
    pdfmetrics.registerFont(TTFont("CJK", fonts / "msyh.ttc", subfontIndex=0))
    pdfmetrics.registerFont(TTFont("CJK-Bold", fonts / "msyhbd.ttc", subfontIndex=0))
    pdfmetrics.registerFontFamily("CJK", normal="CJK", bold="CJK-Bold")
    ink = colors.HexColor("#20252c")
    styles = {
        "title": ParagraphStyle("title", fontName="CJK-Bold", fontSize=20, leading=29, textColor=ink, spaceAfter=13),
        "heading": ParagraphStyle("heading", fontName="CJK-Bold", fontSize=13.8, leading=21, textColor=colors.HexColor("#264c70"), spaceBefore=9, spaceAfter=5, keepWithNext=True),
        "body": ParagraphStyle("body", fontName="CJK", fontSize=10.3, leading=16.5, wordWrap="CJK", textColor=ink, spaceAfter=7),
        "part": ParagraphStyle("part", fontName="CJK", fontSize=10.3, leading=16.5, wordWrap="CJK", textColor=ink, spaceAfter=3),
        "note": ParagraphStyle("note", fontName="CJK", fontSize=8.6, leading=13.5, wordWrap="CJK", textColor=colors.HexColor("#58616b"), spaceAfter=8),
        "caption": ParagraphStyle("caption", fontName="CJK", fontSize=9, leading=14, wordWrap="CJK", alignment=TA_CENTER, textColor=colors.HexColor("#58616b"), spaceBefore=5, spaceAfter=9),
    }
    figure_widths = (435, 475, 460, 470, 475, 203)
    lines = iter(line for line in (ROOT / f"{STEM}.md").read_text(encoding="utf-8").splitlines() if line.strip())
    story = []
    started_questions = False
    figure_count = 0
    for line in lines:
        if line.startswith("# "):
            story.append(Paragraph(inline(line[2:]), styles["title"]))
        elif line.startswith("## "):
            started_questions = True
            if line == "## P4-11":
                story.append(PageBreak())
            story.append(Paragraph(inline(line[3:]), styles["heading"]))
        elif match := re.fullmatch(r"!\[[^\]]+\]\(([^)]+)\)", line):
            file = ROOT / match[1]
            px_w, px_h = ImageReader(file).getSize()
            w = figure_widths[figure_count]
            figure_count += 1
            if figure_count in (2, 3, 4):
                story.append(PageBreak())
            caption = next(lines)
            assert caption.startswith("*图 ") and caption.endswith("*")
            story.append(KeepTogether([
                Image(str(file), width=w, height=w * px_h / px_w, hAlign="CENTER"),
                Paragraph(inline(caption[1:-1]), styles["caption"]),
            ]))
        else:
            style = "note" if not started_questions else "part" if line.startswith("**(") else "body"
            story.append(Paragraph(inline(line), styles[style]))
    assert figure_count == len(figure_widths)

    doc = BaseDocTemplate(str(ROOT / f"{STEM}.pdf"), pagesize=A4, title=TITLE, author="")
    frame = Frame(MARGIN, 44, WIDTH - 2 * MARGIN, HEIGHT - 95,
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates(PageTemplate(id="questions", frames=[frame], onPage=page_marks))
    doc.build(story)


if __name__ == "__main__":
    build()
