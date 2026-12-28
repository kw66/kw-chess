"""Package the rules, clock and self-play harness without any game opponent."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
kit = root / 'tournament/challenge'


def read(p):
    return (root / p).read_text(encoding='utf-8-sig')


def rules():
    source = read('assets/engine.js')
    start = source.index('function createAI(')
    end = source.index('\nreturn {\n  _urlParams', start)
    code = source[:start] + source[end:source.index('// Local file previews')]
    return code.replace('wouldLeaveOwnerUnsafe, createAI, BLACK', 'wouldLeaveOwnerUnsafe, BLACK')


files = {name: read(kit / name) for name in
         ['README.md', 'CONTESTANT.md', 'RULES.md', 'XIANGQI.md',
          'challenge.mjs', 'match.mjs', 'practice.mjs', 'assistant.mjs',
          '参赛助手.cmd', '参赛助手.command', '先读我.txt']}
for name in ['tournament/duel.cjs', 'tournament/starter.cjs']:
    files[name] = read(name)
files['assets/engine.js'] = rules()
files['assets/referee.js'] = read('assets/referee.js')
assert all(token not in source for source in files.values() for token in
           ('original.cjs', 'createBoardSearch', 'chooseBaseline', 'gameSearchData', 'chooseAstra',
            'chooseDeepSeek', 'chooseDoubao', 'ChessRoster', 'kwAstraS2', 'kwDeepSeekS2',
            'kwDoubaoS2', 'kwOpusS2', 'createCampaignPilot', 'organizer/', 'season.lock.json'))
assert len(files) == 15
target = root / 'assets/ai-chess-challenge.zip'
with ZipFile(target, 'w') as archive:
    for name, content in sorted(files.items()):
        info = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = (0o100755 if name.endswith('.command') else 0o100644) << 16
        if name.endswith('.cmd'):
            content = content.replace('\n', '\r\n')
        archive.writestr(info, content.encode(), compress_type=ZIP_DEFLATED, compresslevel=9)
print(target, target.stat().st_size)
