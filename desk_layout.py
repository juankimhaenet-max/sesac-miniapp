"""긴 Markdown 답변을 내용을 생략하지 않는 학습 항목과 페이지로 나눕니다."""

import re
import unicodedata


def answer_sections(answer: str) -> list[tuple[str, str]]:
    sections = []
    label = '안내'
    lines: list[str] = []
    fence = ''
    for line in answer.splitlines():
        marker = re.match(r'^\s*(`{3,}|~{3,})', line)
        if marker:
            fence = '' if fence and marker[1][0] == fence[0] else marker[1]
        heading = re.match(r'^#{1,4}\s+(.+)', line) if not fence and not marker else None
        if heading:
            if any(part.strip() for part in lines):
                sections.append((label, '\n'.join(lines).strip()))
            label = heading[1].strip().strip('#').strip()
            lines = []
        lines.append(line)
    if any(part.strip() for part in lines):
        sections.append((label, '\n'.join(lines).strip()))
    return sections or [('안내', answer)]


def _visual_lines(line: str, width: int = 42) -> list[str]:
    # 한글의 표시 폭을 고려합니다. 원문의 문자는 지우지 않습니다.
    parts = []
    start = 0
    while start < len(line):
        used = 0
        end = start
        while end < len(line):
            size = 2 if unicodedata.east_asian_width(line[end]) in ('W', 'F') else 1
            if used + size > width:
                break
            used += size
            end += 1
        if end < len(line):
            space = line.rfind(' ', start, end)
            if space > start:
                end = space + 1
        parts.append(line[start:end])
        start = end
    if not parts:
        parts.append('')
    return parts


def markdown_pages(markdown: str, budget: int = 10) -> list[str]:
    pages = []
    lines: list[str] = []
    used = 0
    fence = ''

    def finish():
        nonlocal lines, used
        if lines:
            pages.append('\n'.join(lines + ([fence[:3]] if fence else [])).strip())
        lines = [fence] if fence else []
        used = 0

    for line in markdown.splitlines():
        marker = re.match(r'^\s*(`{3,}|~{3,})', line)
        if marker:
            if fence:
                lines.append(line)
                fence = ''
            else:
                if used >= budget - 1:
                    finish()
                fence = line.strip()
                lines.append(line)
            continue
        # 명령어 원문은 유지하고 코드의 줄바꿈은 화면에서 처리합니다.
        parts = [line] if fence else _visual_lines(line)
        # 목록 한 줄을 두 줄로 과대 계산하지 않습니다.
        extra = 1 if not fence and line.startswith('#') else 0
        for index, part in enumerate(parts):
            cost = len(_visual_lines(part)) if fence else 1 + (extra if index == 0 else 0)
            if used + cost > budget:
                finish()
            lines.append(part)
            used += cost
    if lines and any(line.strip() for line in lines):
        finish()
    return pages or ['']
