from __future__ import annotations

import json
import re
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "outputs" / "初中数学三年知识点配套练习与两周计划.md"
EXTRACT_DIR = ROOT.parent / "outputs" / "math_doc_extracts"
OUT = ROOT / "data" / "content.js"


def slugify(text: str, fallback: str) -> str:
    table = {
        "初一": "g7",
        "初二": "g8",
        "初三": "g9",
        "数": "shu",
        "式": "shi",
        "方程": "equation",
        "函数": "function",
        "几何": "geometry",
        "圆": "circle",
        "概率": "probability",
        "统计": "statistics",
    }
    token = fallback
    for key, value in table.items():
        if key in text:
            token += "-" + value
    nums = re.findall(r"\d+(?:\.\d+)?", text)
    if nums:
        token += "-" + "-".join(n.replace(".", "-") for n in nums)
    return token


def difficulty_from_freq(freq: str) -> str:
    return {"★★★": "高频", "★★": "常考", "★": "基础"}.get(freq, "基础")


def grade_from_section(section: str, title: str) -> str:
    if "文档1" in section:
        return "初一"
    if "文档2" in section:
        return "初二"
    if "文档3" in section:
        return "初三"
    if "文档4" in section:
        if any(k in title for k in ["实数", "代数式", "整式", "一次方程", "不等式", "一次函数"]):
            return "总复习-基础"
        if any(k in title for k in ["三角", "四边形", "圆", "二次函数", "反比例"]):
            return "总复习-提升"
        return "总复习"
    return "综合"


def parse_knowledge(md: str) -> list[dict]:
    lines = md.splitlines()
    source_texts = load_source_texts()
    current_doc = ""
    current_chapter = ""
    cards: list[dict] = []
    idx = 1
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if line.startswith("## ") and "文档" in line:
            current_doc = line[3:].strip()
        elif line.startswith("### ") and not line.startswith("### 总原则"):
            current_chapter = line[4:].strip()
        elif line.startswith("#### "):
            title_line = line[5:].strip()
            freq_match = re.search(r"(★+)$", title_line)
            freq = freq_match.group(1) if freq_match else "★"
            title = title_line[: -len(freq)].strip() if freq_match else title_line
            block: list[str] = []
            i += 1
            while i < len(lines) and not lines[i].startswith("#### "):
                if lines[i].startswith("### ") or lines[i].startswith("## "):
                    break
                block.append(lines[i])
                i += 1
            i -= 1

            text = "\n".join(block)
            exercise_text = ""
            training = ""
            m = re.search(r"练习：\n(?P<ex>.*?)(?:\n\n训练目的：(?P<tr>.*?)(?:\n\n|$)|$)", text, re.S)
            if m:
                exercise_text = m.group("ex").strip()
                training = (m.group("tr") or "").strip()
            exercises = []
            for q in re.findall(r"^\d+\.\s*(.+)$", exercise_text, re.M):
                q = q.strip()
                if q:
                    exercises.append(q)
            if not exercises:
                continue
            kid = f"k{idx:03d}-{slugify(title, 'topic')}"
            query = quote(f"初中数学 {title} 中考 讲解")
            source_excerpt = find_source_excerpt(source_texts, current_doc, title) or training
            detail_content = build_detail_content(source_texts, current_doc, title, text, source_excerpt, training)
            cards.append(
                {
                    "id": kid,
                    "source": current_doc,
                    "grade": grade_from_section(current_doc, title),
                    "chapter": current_chapter,
                    "title": title,
                    "frequency": freq,
                    "difficulty": difficulty_from_freq(freq),
                    "excerpt": source_excerpt or "依据原文知识点整理，先掌握定义、性质、判定和常见考法，再进入对应练习。",
                    "detailContent": detail_content,
                    "commonMistake": infer_mistake(title, training),
                    "examFocus": infer_focus(title, current_chapter, freq),
                    "bilibiliSearch": f"https://search.bilibili.com/all?keyword={query}",
                    "exerciseIds": [f"e{idx:03d}-{j+1}" for j in range(len(exercises))],
                    "rawExercises": exercises,
                }
            )
            idx += 1
        i += 1
    return cards


def load_source_texts() -> dict[str, str]:
    mapping = {
        "文档1": "北师大版初一数学知识点梳理.txt",
        "文档2": "初二数学知识点总结(包括八年级人教版上下两册知识内容-非常完整).txt",
        "文档3": "初三数学知识点归纳整理.txt",
        "文档4": "初三数学总复习学案.txt",
    }
    result = {}
    for key, name in mapping.items():
        path = EXTRACT_DIR / name
        if path.exists():
            text = path.read_text(encoding="utf-8", errors="ignore")
            result[key] = normalize_space(text)
    return result


def normalize_space(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\u0001", "").replace("\x15", "")).strip()


def doc_key_from_title(current_doc: str) -> str:
    if "文档1" in current_doc:
        return "文档1"
    if "文档2" in current_doc:
        return "文档2"
    if "文档3" in current_doc:
        return "文档3"
    if "文档4" in current_doc:
        return "文档4"
    return ""


def title_candidates(title: str) -> list[str]:
    title_core = re.sub(r"^\d+(?:\.\d+)?\s*", "", title)
    candidates = [title_core]
    candidates.extend([part for part in re.split(r"[、，,与和及（）() ]+", title_core) if len(part) >= 2])
    return sorted(set(candidates), key=len, reverse=True)


def find_source_detail(source_texts: dict[str, str], current_doc: str, title: str) -> str:
    text = source_texts.get(doc_key_from_title(current_doc), "")
    if not text:
        return ""

    for keyword in title_candidates(title):
        pos = text.find(keyword)
        if pos >= 0:
            start = max(0, pos - 24)
            end = min(len(text), pos + 1200)
            snippet = text[start:end].strip(" ：:;；,，。")
            return snippet + ("..." if end < len(text) else "")
    return ""


def build_detail_content(source_texts: dict[str, str], current_doc: str, title: str, block_text: str, source_excerpt: str, training: str) -> str:
    source_detail = find_source_detail(source_texts, current_doc, title)
    if source_detail:
        return source_detail

    before_exercise = re.split(r"练习：", block_text, maxsplit=1)[0].strip()
    parts = []
    for part in [before_exercise, training, source_excerpt]:
        if part and part not in parts:
            parts.append(part)
    return "\n\n".join(parts) or "依据原文知识点整理，先掌握定义、性质、判定和常见考法，再进入对应练习。"

def find_source_excerpt(source_texts: dict[str, str], current_doc: str, title: str) -> str:
    text = source_texts.get(doc_key_from_title(current_doc), "")
    if not text:
        return ""

    for keyword in title_candidates(title):
        pos = text.find(keyword)
        if pos >= 0:
            start = max(0, pos - 18)
            end = min(len(text), pos + 150)
            snippet = text[start:end].strip(" ：:;；,，。")
            return snippet + ("..." if end < len(text) else "")
    return ""


def infer_mistake(title: str, training: str) -> str:
    rules = [
        ("分式", "先看分母是否为 0；约分前必须先因式分解，分式方程必须验根。"),
        ("二次函数", "不要漏写自变量范围；顶点、对称轴、最值要从同一个解析式中读取。"),
        ("一元二次", "先化为一般式，使用判别式时注意二次项系数不能为 0。"),
        ("圆", "切线证明常要连接圆心和切点；垂径定理注意弦不是直径的条件。"),
        ("概率", "不要把随机事件简单理解为各占一半，必须数清等可能结果。"),
        ("绝对值", "绝对值方程通常有两个解，0 没有倒数。"),
        ("同类项", "同类项只看字母及相同字母指数，不看系数和字母顺序。"),
        ("平行", "判定和性质方向相反，证明时不要倒用条件。"),
        ("全等", "AAA、SSA 不能直接证明三角形全等。"),
        ("三角函数", "先确认相对边、邻边、斜边，tanA 不是 tan 与 A 相乘。"),
    ]
    for key, value in rules:
        if key in title:
            return value
    return training or "审题时先圈关键词、限制条件和要求量，防止漏条件或分类不全。"


def infer_focus(title: str, chapter: str, freq: str) -> str:
    if freq == "★★★":
        base = "福建中考高频，常出现在选择填空、中档解答或综合题入口。"
    elif freq == "★★":
        base = "常考基础，适合用于巩固概念和提高解题速度。"
    else:
        base = "基础识记，目标是快速判断和规范表达。"
    return f"{base} 关联章节：{chapter}。"


def parse_plan(md: str) -> list[dict]:
    rows = re.findall(r"\| 第(\d+)天 \| ([^|]+) \| ([^|]+) \| ([^|]+) \|", md)
    plan = []
    for day, theme, content, tasks in rows:
        plan.append(
            {
                "day": int(day),
                "theme": theme.strip(),
                "content": content.strip(),
                "tasks": tasks.strip(),
                "minutes": 120 if int(day) in {7, 14} else 150,
            }
        )
    return plan


def build_exercises(cards: list[dict]) -> list[dict]:
    exercises = []
    for card in cards:
        for index, question in enumerate(card.pop("rawExercises"), 1):
            exercises.append(
                {
                    "id": f"{card['exerciseIds'][index - 1]}",
                    "knowledgeId": card["id"],
                    "grade": card["grade"],
                    "title": card["title"],
                    "type": "练习题",
                    "difficulty": "提升" if card["frequency"] == "★★★" and index >= 3 else ("基础" if index == 1 else "巩固"),
                    "source": "文档配套/模拟题",
                    "question": question,
                    "hint": card["excerpt"],
                    "answer": "建议先独立完成；答案与解析将在第二阶段真题库中逐步补齐。",
                }
            )
    return exercises


def main() -> None:
    md = SOURCE.read_text(encoding="utf-8")
    cards = parse_knowledge(md)
    plan = parse_plan(md)
    exercises = build_exercises(cards)
    OUT.write_text(
        "window.MATH_APP_DATA = "
        + json.dumps(
            {"knowledge": cards, "plan": plan, "exercises": exercises},
            ensure_ascii=False,
            indent=2,
        )
        + ";\n",
        encoding="utf-8",
    )
    print(f"knowledge={len(cards)} exercises={len(exercises)} plan={len(plan)} -> {OUT}")


if __name__ == "__main__":
    main()



