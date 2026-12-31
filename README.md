# MC1271 Language & Studio (MC1271 Languages)

MC1271 Language is an independent, bounded scripting language developed by MC1271 Studio. It uses `.mc1271` source files, an SDK, the `mc1271lang` CLI, and an independent Windows editor, MC1271 Studio. It is not a Minecraft mod language or a fork of Java.

MC1271 Language 是 MC1271 Studio 自研的脚本语言，提供 SDK、命令行、专用编辑器、构建与诊断功能。源码扩展名为 `.mc1271`，第一行必须为 `mc1271`。它并非 Minecraft 模组语言或 Java 分支。

[Official website / 官网](https://mc1271.dpdns.org/developers) · [Web Playground / 在线体验](https://mc1271.dpdns.org/playground) · [MIT License](LICENSE)

## Current releases / 当前发行版

| Version | Channel | Capabilities |
| --- | --- | --- |
| [0.7.0](https://github.com/mc1271-studio/MC1271-Language/releases/tag/v0.7.0) | Stable / 正式版 | 75 SDK functions; lists/maps, HTTPS, authorized Shell, OBJ geometry, managed DLL and Windows 3D game EXE; 50 highlighting profiles. |
| [0.8.0 Preview 1](https://github.com/mc1271-studio/MC1271-Language/releases/tag/v0.8.0-preview.1) | Preview / 预览版 | 101 SDK functions (26 additions), 24 external language adapters plus HTML preview, RGB/RGBA, `calc`, `++`/`--`, unary `+`, empty `return`, custom compiler and offline Windows Sandbox configuration. |

Stable 0.7.0 remains the recommended production release. Preview 0.8.0 is not a stable update. The SDK and external toolchains are distinct from the MC1271 grammar; 50 highlighting profiles do not mean 50 installed compilers.

正式版 0.7.0 仍为推荐版本。0.8.0 Preview 1 新增外部编译运行、网页预览、彩色场景与 UI、数学计算、工具依赖识别和自定义工具链；预览版不等于正式版。外部工具须安装对应依赖并由用户确认。

## Quick start / 快速入门

Install either signed Setup.exe or MSI (not both). Default location: `C:\Program Files\MC1271 STUDIO\MC1271 Languages`. These are x64 Windows installers; use a compatible x64 .NET Desktop Runtime (10 or later). Building EXE/DLL also requires a compatible .NET SDK. Open a new PowerShell window:

```powershell
mc1271lang version
mc1271lang sdk-info
mc1271lang check hello.mc1271
mc1271lang run hello.mc1271
```

Save this as `hello.mc1271`. The first line is a header, imports precede statements, and keywords are English. Use `io.print`, not Python `print()` or Java `System.out.println`.

```mc1271
mc1271
import io;
import test;

const rounds = 5;
let score = 0;
for (let i = 1; i <= rounds; i += 1) {
    if (i == 3) { continue; }
    score += i * 2;
}
test.eq(score, 24);
io.print("Score: " + score);
```

Expected output / 预期输出: `Score: 24`. This is the published source archive’s `examples/tutorial.mc1271` example (both releases).

## Syntax reference / 语法速查

| Syntax | Meaning / 用途 |
| --- | --- |
| `let x = 0;` / `const rounds = 5;` | Mutable / immutable bindings 可变变量、常量 |
| `if (x == 1) { ... } else { ... }` | Conditional 条件判断 |
| `for (let i = 1; i <= 5; i += 1) { ... }` | Counted loop 循环 |
| `repeat (8) { ... }` | Repeat 循环；`break`、`continue` |
| `do { ... } while (condition);` | Post-test loop 至少执行一次 |
| `fn done() { return; }` | Empty return returns null; **0.8 preview only** |
| `import io;` / `import "lib/score.mc1271" as score;` | Built-in modules or named relative project imports |
| `unless (ready) { ... }` | Negative branch |
| `score >= 20 ? "Gold" : "Silver"` | Conditional expression |
| `try { raise "No data."; } catch (reason) { io.print(reason); }` | Recoverable language errors, not transaction rollback |
| `assert(score >= 0, "Invalid score.");` | Assert; cannot be caught by recovery |

0.7.0 supports list/map literals, null and read indexing. 0.8 preview adds `count++;`, `count--;`, unary `+value` and `return;`. Use `check` before running: it checks syntax, imports and reference/arity errors, not runtime values. `run` uses bounded execution, `test FILE` checks optimizer parity.

### JSON and collections / 数据处理 (0.7+)

```mc1271
mc1271
import io;
import json;
import collections;
let tasks = collections.list();
tasks = collections.append(tasks, "Build");
tasks = collections.append(tasks, "Test");
let project = collections.map();
project = collections.set(project, "name", "MC1271");
project = collections.set(project, "tasks", tasks);
let document = json.stringify(project);
io.print(document);
let restored = json.parse(document);
io.print(collections.get(restored, "name"));
io.print(collections.count(collections.get(restored, "tasks")));
```

Source: `examples/data.mc1271`. Collections return updated values; do not assume mutation in place. The last two printed values are `MC1271` and `2`.

### Color, math and graphics / 颜色、计算和图形 (0.8 preview)

```mc1271
mc1271
import io;
import calc;
import color;
import scene;
import ui;
let count = 1;
count++;
io.print(calc.gcd(84, 36));
io.print(color.css(color.rgb(255, 20, 10)));
scene.color(color.rgb(255, 20, 10));
scene.box(0,0,0,2,2,2);
ui.title("Color example");
ui.text_color("Red text",color.rgb(255,20,10));
```

Based on the official 0.8.0 release example. Numeric results: `12` and `#FF140AFF`. Scene and UI render RGB; actual alpha blending and colored OBJ materials are not implemented.

## Build and external toolchains / 构建与多语言

```powershell
mc1271lang build hello.mc1271 Hello.exe
mc1271lang build hello.mc1271 Hello.dll
mc1271lang build examples/game3d.mc1271 Game.exe --game
```

0.7 supports managed DLL and Windows rendered 3D game EXE. Windows x64/x86/ARM64, Linux x64/ARM64 and macOS x64/ARM64 are available compiler targets; Linux x64 and macOS ARM64 cross-build samples passed. Full native macOS editor, Android APK and SYS driver generation are not included.

0.8 preview includes Python, JS, TypeScript, C, C++, C#, Java, Go, Rust, Lua, Ruby, PHP, Perl, PowerShell, R, Julia, Dart, F#, Elixir, Haskell, Nim, Zig, Racket and Groovy adapters, plus trusted HTML browser preview. Each needs the external toolchain; single-file adapters are not universal project build systems. The published tests actually cover Python, Node, Go, C#, freestanding native C++ and explicit SDK interop. Full C++ standard-library compilation and real Windows Sandbox VM execution remain unverified.

```powershell
mc1271lang tools
mc1271lang tool-check sample.cpp --trusted
mc1271lang tool-run sample.py --trusted
mc1271lang tool-build sample.cpp Sample.exe --trusted
```

Only execute trusted source and approved tools. Network/Shell operations require explicit host/executable grants; normal external tools run on the host, not in a VM. The optional offline Windows Sandbox configuration needs the Windows feature enabled; it fails closed if unavailable.

## Source, SDK and verification / 源码与验证

Download the explicitly named source ZIP attached to each release, not the automatically generated GitHub source snapshot:

- [0.7.0 complete source](https://github.com/mc1271-studio/MC1271-Language/releases/download/v0.7.0/MC1271-Languages-0.7.0-Source.zip)
- [0.8.0 Preview 1 complete source](https://github.com/mc1271-studio/MC1271-Language/releases/download/v0.8.0-preview.1/MC1271-Languages-0.8.0-Source.zip)

Each archive includes source, examples and build instructions. Windows build: `pwsh -File ./build.ps1`. Official release notes report 162 language/SDK regression checks, with the detailed QA and limits specified per release. Verify hashes against the release attachments; installer signing private keys are not included. For release-specific features, consult RELEASE, QA, TUTORIAL-Syntax and examples inside the corresponding archive. The browser Playground implements a compatible subset, not every desktop SDK or native compiler.

[Historical 0.4 source](MC1271-Language-0.4.0-Source.zip) · [Historical Chinese tutorial](TUTORIAL-zh-CN.md) · [All releases](https://github.com/mc1271-studio/MC1271-Language/releases)
