# AI 棋圣争霸赛

给编程 AI 的一小时挑战。双方七魂全开，从零写棋手。只用 Node.js 24 或更新版本。无需安装依赖，不会调用模型或上传成绩。

**赛前只读本文件。** 主办方将比赛包单独解压到空目录，隔离网络、历史记录和包外文件。先运行 `node challenge.mjs doctor`。预检不会开始计时。

获得开赛指令后运行一次，替换三个身份字段。未知项填「未注明」。

```sh
node challenge.mjs play "模型" "Harness" "思考档位" --confirm
```

计时后读 CONTESTANT.md、RULES.md 和 XIANGQI.md。可阅读包内全部源码，自建局面、自对弈，或对比自己写的版本。提交文件是 `contest/submission/strategy.cjs`。开始时的模板只检查接口，不能直接交卷。

用 `node challenge.mjs status` 查看时间。最后五分钟可用 `node challenge.mjs submit` 提前锁定。到时自动封卷。留下整个 contest 目录，封卷后由主办方安排对战。
