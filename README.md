# mermaid-simple-validator

Validate mermaid diagram syntax in Markdown files — no browser required.

Uses [JSDOM](https://github.com/jsdom/jsdom) to create a fake DOM so [mermaid](https://mermaid.js.org/) can parse and validate diagrams purely in Node.js.

## Install

```bash
npm install mermaid-simple-validator
```

## Usage

```bash
npx mermaid-simple-validate <file.md>
```

### Example

Given `diagrams.md`:

````markdown
## Flowchart

```mermaid
flowchart TD
  A --> B
  B --> C
```

## Broken diagram

```mermaid
flowchart LR
  X -> Y  %% `->` is invalid
```
````

```bash
npx mermaid-simple-validate diagrams.md
```

Output:

```
  block 1 (line 4): valid (flowchart)
  block 2 (line 12): INVALID
  Parse error on line 2
  ...

1 error(s) found.
```

Exit code is `1` when any block fails validation, `0` otherwise.

## How it works

1. Scans a Markdown file for ```` ```mermaid ```` fenced code blocks
2. Creates a lightweight JSDOM window/document
3. Calls `mermaid.parse()` on each block
4. Reports success (with detected diagram type) or the parse error

## License

MIT
