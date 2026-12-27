"""PANDECTA 塔伦语音系与构词核验模块（CON-E-01..05, CON-F-01）。

纯 Python 标准库实现，供 tools/audit.py 与 tools/sync_index.py 调用。
规则要点：
- ng 为双字母单音位 /ŋ/；辅音十四：p,t,k,b,d,g,m,n,ŋ,s,h,l,r,w；元音五：a,e,i,o,u。
- 韵尾仅限 m,n,ŋ,s,l,r；音节式 CV 或 CVC（重音在倒数第二音节）；
  词内不得有相邻元音字母；词首辅音不得为 ŋ；词末辅音须属六韵尾。
- 现代词根词首须有声母辅音；古典天体名、陆块名与外来借词特许词首零声母（CON-E-02 白名单）。
- 共时跨音节辅音丛仅限白名单 {mp,mb,nt,nd,ŋk,ŋg,sp,st,sk}（ng 归一化为 ŋ 后检查）；
  CON-E-04 仅豁免著录词 Senha 的跨音节 nh（古词根 *seŋga 擦音化痕迹），不得类推。
- 地名后缀判定以音节切分后独立末音节恰等于 or/ma/an/un 为准（CON-F-01），
  不用于历法月名、人名与币名。
"""

from __future__ import annotations

VOWELS = frozenset("aeiou")
CONSONANTS = frozenset("ptkbdgmnsŋhrlw")
CODAS = frozenset({"m", "n", "ŋ", "s", "l", "r"})
CLUSTERS = frozenset({"mp", "mb", "nt", "nd", "ŋk", "ŋg", "sp", "st", "sk"})
ZERO_ONSET_WORDS = frozenset({"angkara", "owas", "arusen", "uremes"})
SENHA_EXEMPT_WORDS = frozenset({"senha"})
PLACE_SUFFIXES = frozenset({"or", "ma", "an", "un"})

BAD_LETTERS = frozenset("cfjqvxyz")  # 其他拉丁字母均非本音系音位


def normalize(word: str) -> str:
    return word.lower().replace("ng", "ŋ")


def _split_syllables(tokens: str, allow_initial_zero: bool):
    """Split normalized phoneme string into CV/CVC syllables (CVC coda only at word end or before consonant)."""
    n = len(tokens)

    def rec(i: int, is_first: bool):
        if i == n:
            return []
        # 1) C-start syllable (onset consonant cannot be ŋ)
        if tokens[i] in CONSONANTS and tokens[i] != "ŋ":
            if i + 1 < n and tokens[i + 1] in VOWELS:
                # Try CV (open syllable, maximal onset)
                r = rec(i + 2, False)
                if r is not None:
                    return [tokens[i : i + 2]] + r
                # Try CVC: need coda at i+2, and after coda either end-of-word or next consonant onset
                if i + 2 < n and tokens[i + 2] in CODAS:
                    if i + 3 == n:
                        return [tokens[i : i + 3]]
                    if i + 3 < n and tokens[i + 3] in CONSONANTS and tokens[i + 3] != "ŋ":
                        r2 = rec(i + 3, False)
                        if r2 is not None:
                            return [tokens[i : i + 3]] + r2
        # 2) Initial zero-onset syllable (only first syllable of whitelisted word)
        if is_first and allow_initial_zero and tokens[i] in VOWELS:
            r = rec(i + 1, False)
            if r is not None:
                return [tokens[i : i + 1]] + r
            if i + 1 < n and tokens[i + 1] in CODAS:
                if i + 2 == n:
                    return [tokens[i : i + 2]]
                if i + 2 < n and tokens[i + 2] in CONSONANTS and tokens[i + 2] != "ŋ":
                    r2 = rec(i + 2, False)
                    if r2 is not None:
                        return [tokens[i : i + 2]] + r2
        return None

    return rec(0, True)


def check_word(word: str, zero_onset: bool | None = None):
    """Validate a single Latin token (no spaces/hyphens). Returns (ok, errors, syllables)."""
    w = word.strip().strip("·.,;:'\"（）()《》「」")
    errors = []
    if not w:
        return False, ["empty word"], []
    low = w.lower()
    # Check raw alphabet characters (ng allowed as digraph)
    tmp = low.replace("ng", "ŋ")
    for ch in tmp:
        if ch not in VOWELS and ch not in CONSONANTS:
            errors.append(f"非法音系字母/字符 '{ch}'")
    if errors:
        return False, errors, []

    norm = normalize(w)
    # adjacent vowels in raw letters (ng is consonant phoneme so 'an' etc. fine)
    # Check on normalized form (ng->ŋ consonant already)
    for a, b in zip(norm, norm[1:]):
        if a in VOWELS and b in VOWELS:
            errors.append(f"相邻元音字母（{norm}）")
            break

    if zero_onset is None:
        allow_zero = low in ZERO_ONSET_WORDS
    else:
        allow_zero = zero_onset
    if zero_onset is True and low not in ZERO_ONSET_WORDS:
        # Explicit grant still checks zero onset only at first syllable
        allow_zero = True

    syl = _split_syllables(norm, allow_zero)
    if syl is None:
        errors.append(f"无法切分为合法 CV/CVC 音节序列：{norm}")
        return False, errors, []

    # Word-initial consonant cannot be ŋ
    if syl[0][0] == "ŋ":
        errors.append("词首辅音不得为 ng(ŋ)")

    # Check each syllable coda and structure
    for s in syl:
        if len(s) < 2 or len(s) > 3:
            # zero-onset initial V has length 1 (allowed if allow_zero), VC length 2 has len 2 (s[0] vowel)
            if not (len(s) == 1 and allow_zero):
                errors.append(f"音节 {s} 长度不合 CV/CVC（含特许零声母首音节）")
        if s[0] not in VOWELS:
            # normal C-start syllable: C V or C V C
            if len(s) not in (2, 3) or s[1] not in VOWELS:
                errors.append(f"音节 {s} 结构非 CV/CVC")
            if len(s) == 3 and s[2] not in CODAS:
                errors.append(f"音节 {s} 韵尾 {s[2]} 不在六韵尾内")
        else:
            # zero onset syllable (only first allowed)
            if len(s) == 2 and s[1] not in CODAS:
                errors.append(f"零声母音节 {s} 韵尾不合法")
        # coda check for last phoneme if consonant
        if s[-1] in CONSONANTS and s[-1] not in CODAS:
            errors.append(f"音节末辅音 {s[-1]} 不是合法韵尾")

    # Word-final sound check
    if syl[-1][-1] in CONSONANTS and syl[-1][-1] not in CODAS:
        errors.append("词末辅音超出六韵尾范围")

    # Adjacent cross-syllable clusters: if syllable k has coda C1 and syllable k+1 has onset C2, cluster = C1+C2
    exempt_nh = low in SENHA_EXEMPT_WORDS
    for k in range(len(syl) - 1):
        c1 = syl[k][-1] if syl[k][-1] in CONSONANTS else None
        c2 = syl[k + 1][0] if syl[k + 1][0] in CONSONANTS else None
        if c1 and c2:
            cluster = c1 + c2
            if cluster in CLUSTERS:
                continue
            if cluster == "nh" and exempt_nh:
                continue
            errors.append(f"跨音节辅音丛 {cluster} 不在白名单内（音节 {syl[k]}|{syl[k+1]}）")
        if c1 and not c2:
            errors.append(f"相邻音节间缺声母（韵尾 {c1} 后接零声母音节）")

    return len(errors) == 0, errors, syl


def stress_syllable(syllables):
    """CON-E-02: stress always on penultimate syllable."""
    if len(syllables) < 2:
        return syllables[0] if syllables else ""
    return syllables[-2]


def place_suffix_class(latin_place: str):
    """CON-F-01: return matched suffix or None (based on last syllable == suffix)."""
    ok, errs, syl = check_word(latin_place)
    if not ok or not syl:
        return None
    last = syl[-1]
    return last if last in PLACE_SUFFIXES else None


def syl_dot(syllables):
    return "·".join(syllables)
