<h1 align="center">Tahoe UI</h1>

<p align="center">One React interface for people and agents.</p>

<p align="center">
  <a href="#ask-your-agent">Prompt</a> ·
  <a href="#install">Install</a> ·
  <a href="https://www.z1han.com/tahoeui/board">Demo</a> ·
  <a href="https://www.z1han.com/tahoeui">Docs</a>
</p>

<p align="center">
  <a href="https://www.z1han.com/tahoeui">
    <img src="media/tahoe.webp" width="100%" alt="An agent asks for approval. The lake-blue Approve button separates into its visual layers.">
  </a>
</p>

## Ask your agent

> Add a **4 weeks / 12 weeks** switch to my dashboard using Tahoe UI. Keep the chart and the agent connected to the same date range.
>
> If Tahoe UI is missing, run `npx tahoeui init` and follow the setup instructions. Set `data-accent="lake"` on the `.tahoeui` root. Run `npx tahoeui list`, then use `npx tahoeui add` to install only what you need. Read the installed TypeScript props before wiring up the controls.
>
> Check that switching the range updates the chart without resetting my channel filters.

## Try the handoff

Ask **“What should we cut?”** The agent brings the cost per customer chart to the top. Select **12 weeks** to see whether the trend holds. You can change the agent’s work without writing another prompt.

<p align="center">
  <a href="https://www.z1han.com/tahoeui/board">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="media/board-dark.webp">
      <img src="media/board-light.webp" width="100%" alt="Growth dashboard with a period switch, channel filters and weekly signups beside the agent conversation.">
    </picture>
  </a>
</p>

**[Open the dashboard →](https://www.z1han.com/tahoeui/board)**

The demo uses sample data and scripted replies. The template is online only and can’t be installed yet.

## Install

React 19 · Tailwind CSS 4 · Node.js 20.11+

```bash
npx tahoeui init
npx tahoeui add tabs
```

The CLI installs dependencies and copies editable source into your app. Use the paths printed by `init`.

<details>
<summary><strong>Next.js layout</strong> · Load the theme and provider</summary>

With the `@/` alias, import the theme after your global styles. Keep any existing body classes.

```tsx
import "./globals.css";
import "@/components/tahoeui/styles.css";
import { TahoeProvider } from "@/components/tahoeui/system/provider";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="tahoeui" data-accent="lake">
        <TahoeProvider>{children}</TahoeProvider>
      </body>
    </html>
  );
}
```

</details>

<details>
<summary><strong>React example</strong> · Share a range between a person and an agent</summary>

Pass the chart’s current range as `weeks`. Connect both `onChange` and your agent’s range action to the same setter. The tabs reflect changes from either side.

```tsx
"use client";

import { Tabs, TabsItem } from "@/components/tahoeui/ui/tabs";

type RangeProps = {
  weeks: 4 | 12;
  onChange: (weeks: 4 | 12) => void;
};

export function Range({ weeks, onChange }: RangeProps) {
  return (
    <Tabs
      aria-label="Period"
      selectedIndex={weeks === 4 ? 0 : 1}
      onSelect={(index) => onChange(index === 0 ? 4 : 12)}
    >
      <TabsItem index={0} label="4 weeks" />
      <TabsItem index={1} label="12 weeks" />
    </Tabs>
  );
}
```

</details>

## Component guide

**For coding agents** · Run `npx tahoeui list` for all 26 components. In this repo, [system.json](system.json) maps each name to its files and dependencies. In an app, check the installed files for the exact props and exports.

- [Tabs](source/ui/tabs.tsx) for a few visible choices. [Select](source/ui/select.tsx) for a longer list. [Combobox](source/ui/combobox.tsx) when people need to search.
- [Conversation](source/ui/conversation.tsx) for the thread, [Message](source/ui/message.tsx) for each reply and [Composer](source/ui/composer.tsx) for sending and stopping.
- [ToolCall](source/ui/tool-call.tsx) for tool progress and approval requests. Your app enforces permissions.

**For agents in your app** · [UI SDK](https://www.z1han.com/tahoeui/ui-sdk) lets an agent operate the same controls a person sees. [AI SDK](https://www.z1han.com/tahoeui/ai-sdk) connects messages and tool calls to your model. Installing the components alone doesn’t connect a model.

## Working with source

`add` keeps your edits. **`npx tahoeui@latest update` overwrites installed files.** Back up local changes before updating.

To contribute, edit [source](source/) and update [system.json](system.json) if files or dependencies change. Run `npm test` and `npm pack --dry-run` before submitting.

---

[npm](https://www.npmjs.com/package/tahoeui) · [MIT license](LICENSE) · [Third-party credits](NOTICE.md)
