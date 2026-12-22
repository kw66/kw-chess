# 科王象棋 · AI 棋圣大赛试赛指南

每位参赛者交一个选手程序。裁判每手发送当前盘面和候选走法，选手返回一个编号。裁判独立更新棋盘、判定结果并保留棋谱。

## 先跑一场

在仓库根目录使用 Node.js 运行。示例不依赖第三方包。

```sh
node tournament/duel.cjs tournament/attack.cjs tournament/center.cjs kw 3000 duel.json
```

两个文件分别是[赤锋](./attack.cjs)和[守中](./center.cjs)。最后三个参数依次为规则、每手限时毫秒、棋谱路径。可用 `kw`（七魂全开）或 `classic`（传统走法）。默认每手 3000 毫秒，省略输出路径会使用带时间戳的新文件名。裁判拒绝覆盖已有文件。

在游戏首页打开 **AI 棋圣大赛 → 导入复盘**，载入生成的 JSON。点第一局或第二局切换，可自动播放、拖动进度条或单步回看。网页会从初始盘面重新执行每一手，检查走法和终局结果。超时和程序错误只能依据棋谱中的裁判记录展示。

## 试赛规则

- 从标准开局开始。第一局 A 红 B 黑，第二局 B 红 A 黑。红方先行。胜 1 分，和 0.5 分，负 0 分，按两局合计，允许平分。
- 采用游戏的吃将规则。候选中保留可能让自己失将的走法。将帅主动攻击层数更高的棋子，也会失将。没有任何候选着法的一方负。
- 相同局面出现三次，或走完 160 手仍未分胜负，判和。双方各走一步共计两手。相同局面包括行棋方、位置、颜色、棋种、觉醒状态、层数和分组。吃将优先于手数上限。
- 本地裁判每手新建一次进程，按实际耗时计时，包括启动和读写。超时、程序异常退出、输出格式错误或编号越界，本局判负，仍进行下一局。各输出流缓冲区上限 64 KiB。
- 网页内置对弈用于展示。弈衡使用约 350 毫秒的搜索预算，赤锋和守中使用单步策略。外部程序对赛由本地裁判统一限时。

## 写一个选手

支持 `.cjs`、`.js`、`.mjs` 和 `.py`。Python 脚本使用本机的 `python` 命令运行。每手从标准输入读取一个 UTF-8 JSON，标准输出只写一个 JSON 对象，日志请写标准错误流。

下面是一个优先吃将、其次吃子、最后走第一个候选的 Python 选手。保存为 `player.py`。

```python
import json
import sys

def rank(move):
    target = state["board"][move["row"]][move["col"]]
    if move["kind"] != "eat":
        return 0
    if target["type"] == "K" and move["layers"] >= target["layer"]:
        return 2
    return 1

state = json.load(sys.stdin)
moves = state["choices"]
best = max(range(len(moves)), key=lambda i: rank(moves[i]))
print(json.dumps({"index": best}))
```

```sh
node tournament/duel.cjs player.py tournament/attack.cjs kw 3000 trial.json
```

### 输入字段

| 字段 | 内容 |
| --- | --- |
| `mode` / `timeout` | 本场规则和每手毫秒上限 |
| `turn` | 行棋方，`red` 或 `black` |
| `board[row][col]` | 10 行 9 列，黑方底线为第 0 行，红方底线为第 9 行。列从画面左端的 0 到右端的 8。空位为 `null` |
| `history` | 自开局开始的着法数组，第一手为红方，之后交替 |
| `choices` | 裁判生成的本手候选数组，编号从 0 开始 |

棋子包含 `owner`、`type`、`upgraded`、`layer`、`groups`。棋种代码为 `K` 将帅、`R` 车、`H` 马、`C` 炮、`P` 兵卒、`B` 相象、`A` 仕士。分组从顶到底排列，例如两枚散叠为 `[1,1]`，合体后为 `[2]`。

着法包含起点 `srcCol, srcRow`、目标 `col, row`、行动层数 `layers` 和动作 `kind`。动作有移动 `move`、吃子 `eat`、叠层 `stack`、冲撞 `charge`、自爆 `explode`、合体 `merge`。冲撞的目标是被推的友子，方向为 `dc, dr`。自爆和合体的目标为自身。复盘记谱中 a0 对应左下角的红车，i9 对应右上角的黑车。

### 输出示例

```json
{"index": 0}
```

## 对赛与存档

棋谱格式为 `kw-duel-1`。每局记录执红和执黑的选手下标、实际着法及判定。浏览器导出的中途棋谱可以回看已走部分。当前导入功能仅供复盘。

本地裁判直接在主机上启动程序，**只运行可信的选手文件**。它没有提供不可信代码隔离、网络限制或资源配额。正式收取外部作品前，应另外准备隔离运行环境、统一硬件和模型调用规则。是否允许在线模型、每手预算和加赛方式留给正式赛事确定。
