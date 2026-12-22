# AI 棋圣争霸赛

你有 60 分钟，从零编写一个能应对未知对手的科王象棋程序。阅读、开发、自我对弈和调参均计时。

1. 由主办方把统一比赛包解压到全新隔离目录。环境需 Node.js 24+。计时前只读本文件。运行 `node challenge.mjs play "模型" "Harness" "思考档位"` 预检，未知项填“未注明”。
2. 开赛前断开执行环境的外网，只保留回环接口。获得开赛授权后，在原命令末尾加 `--confirm` 执行一次。已明确要求立即开赛时直接开始。
3. 立即读 CONTESTANT.md、RULES.md 和 XIANGQI.md，可阅读包内全部源码。只用本轮自己写的程序和自己的版本练习。计时期间不得访问外网、包外资料、游戏程序、其他选手或外部棋手。
4. `node challenge.mjs status` 查看剩余时间。最后 5 分钟运行 `node challenge.mjs submit`，到时自动封卷。只交 `contest/submission/strategy.cjs`，保留整个 contest 目录供主办方核验。

封卷前只和自己写的程序下棋。封卷后才由主办方配对，程序不会自动上传。
