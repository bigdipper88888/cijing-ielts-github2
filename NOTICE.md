# 词境 · IELTS 8+ — 来源与版权说明

## 内容来源

本项目的词条、释义、例句、同义辨析和例图来自用户提供的以下学习资料，并在此基础上重新编排、清洗和补充：

1. **James《Reading Club Vocabulary Vol.01 · One Word Per Page》**
   - 136 个核心词条
   - 词根记忆、雅思例句、同义辨析
   - 136 张杂志风插画（已压缩为 WebP）
2. **James《SPEAK 30 天雅思口语高级词汇》**
   - 360 个口语表达
   - 按 24 个 DAY / 6 个主题整理
3. **James《IELTS 10 Idioms Issue 01》与《Issue 02》**
   - 20 个习语
   - 每个习语 2 条例句

原始资料的权利归 **James English Studio / 爵士英语研习社** 及相应权利人所有。

## 使用边界

- 本项目代码采用 MIT License。
- **词条文本、例句、插画、封面等内容的版权不在 MIT 授权范围内。**
- 本仓库仅用于个人学习与作品展示。若要公开分发、商用，或将插画用于商业产品，请先取得原权利人授权，或将 `assets/img/words/` 中的插画替换为你拥有权利的图片。
- 如果公开 GitHub 仓库，建议先确认插画授权；否则可将仓库设为私有，或删除例图后仅保留文字词卡（在 `tools/extract_reading.py` 中跳过图片导出，并调整数据中的 `scene` 字段）。

## 代码

- 页面：原生 HTML / CSS / JavaScript，无框架、无构建依赖。
- 数据提取与打包脚本：Python 3 + PyMuPDF + Pillow。
- 发音：设备内置 `speechSynthesis`，不包含任何第三方音频文件。
- 无网络请求、无账号系统、无统计埋点。
