# MkBrowser User Guide

MkBrowser is a file explorer and Markdown editor that helps you manage Markdown notes with inline rendering. This User Guide gives complete instructions, but watching **[All Demo Videos](https://clay-ferguson.github.io/videos/)** first is an easier way to get started.

<!-- TOC -->
* [MkBrowser User Guide](#mkbrowser-user-guide)
* [Tab Bar](#tab-bar)
* [Browsing and Editing](#browsing-and-editing)
  * [Viewing Content](#viewing-content)
  * [Expand All / Collapse All](#expand-all--collapse-all)
  * [Hashtag Highlighting](#hashtag-highlighting)
  * [Running Shell Scripts](#running-shell-scripts)
    * [Suppressing the Terminal Window](#suppressing-the-terminal-window)
  * [Editing Files](#editing-files)
    * [Automatic Heading in New Files](#automatic-heading-in-new-files)
    * [Inserting Links to Other Files](#inserting-links-to-other-files)
    * [Inserting Objects](#inserting-objects)
    * [Removing a Property or Tag](#removing-a-property-or-tag)
    * [Editor Keyboard Shortcuts](#editor-keyboard-shortcuts)
    * [Thesaurus](#thesaurus)
  * [Automatic Table of Contents Generation](#automatic-table-of-contents-generation)
  * [Tag Picker](#tag-picker)
    * [Category behavior](#category-behavior)
    * [Hierarchical tags](#hierarchical-tags)
    * [Managing your hashtag library (Tags Editor)](#managing-your-hashtag-library-tags-editor)
  * [Renaming](#renaming)
  * [File Operations (Cut, Copy, Paste, Delete)](#file-operations-cut-copy-paste-delete)
  * [Make Folder (Wrap a File in a Folder)](#make-folder-wrap-a-file-in-a-folder)
  * [Navigating Folders](#navigating-folders)
    * [Recent Folders](#recent-folders)
    * [Up Level](#up-level)
    * [Browsing to a Folder from the Index Tree](#browsing-to-a-folder-from-the-index-tree)
    * [Opening a Folder in Your System's File Manager](#opening-a-folder-in-your-systems-file-manager)
  * [Drag and Drop](#drag-and-drop)
* [Bookmarks](#bookmarks)
  * [Adding a Bookmark](#adding-a-bookmark)
  * [Removing a Bookmark](#removing-a-bookmark)
  * [Navigating with Bookmarks](#navigating-with-bookmarks)
  * [Renaming and Deleting Bookmarks](#renaming-and-deleting-bookmarks)
* [Edit Menu Features](#edit-menu-features)
  * [Bookmark](#bookmark)
  * [Undo Cut](#undo-cut)
  * [Select All](#select-all)
  * [Unselect All](#unselect-all)
  * [Split](#split)
  * [Join](#join)
  * [Replace in Files](#replace-in-files)
  * [Cut and Paste](#cut-and-paste)
  * [Delete](#delete)
  * [Split and Join](#split-and-join)
    * [Split](#split-1)
    * [Join](#join-1)
* [File Attachments](#file-attachments)
  * [How Attachments Work](#how-attachments-work)
  * [Adding Attachments](#adding-attachments)
  * [Renaming](#renaming-1)
  * [Viewing Attachments](#viewing-attachments)
* [Document Mode](#document-mode)
  * [Enabling Document Mode](#enabling-document-mode)
  * [Editing Mode](#editing-mode)
  * [Inserting New Files and Folders](#inserting-new-files-and-folders)
  * [Disabling Document Mode](#disabling-document-mode)
* [Searching](#searching)
  * [Using Search](#using-search)
  * [Search Results](#search-results)
    * [Sorting by a Column](#sorting-by-a-column)
  * [Advanced Search Predicates](#advanced-search-predicates)
  * [Custom Sort Order](#custom-sort-order)
  * [Tag Category Columns](#tag-category-columns)
  * [Property Columns](#property-columns)
  * [Search Highlight](#search-highlight)
  * [Searching the Help Tab](#searching-the-help-tab)
  * [Saving Search Definitions](#saving-search-definitions)
  * [Timeline](#timeline)
  * [Search Tips](#search-tips)
    * [Find Recent Edits](#find-recent-edits)
    * [Find Upcoming Calendar Items](#find-upcoming-calendar-items)
    * [Search by Hashtag](#search-by-hashtag)
* [Replace in Files](#replace-in-files-1)
  * [Using Replace in Files](#using-replace-in-files)
  * [What Happens](#what-happens)
  * [Results Summary](#results-summary)
  * [Tips](#tips)
* [Folder Analysis](#folder-analysis)
  * [Running an Analysis](#running-an-analysis)
  * [What Gets Scanned](#what-gets-scanned)
  * [Analysis Results](#analysis-results)
  * [The Analysis Tab](#the-analysis-tab)
  * [Clicking a Tag](#clicking-a-tag)
* [Folder Graph](#folder-graph)
  * [Launching the Graph](#launching-the-graph)
  * [Reading the Graph](#reading-the-graph)
  * [Interacting with the Graph](#interacting-with-the-graph)
  * [Tab Persistence](#tab-persistence)
  * [Scan Limits](#scan-limits)
  * [Search-based Graph](#search-based-graph)
* [Exporting](#exporting)
  * [Export to Folder (HTML)](#export-to-folder-html)
* [Markdown Support](#markdown-support)
  * [Column Layout (`|||`)](#column-layout-)
* [Wikilinks](#wikilinks)
  * [Syntax](#syntax)
  * [Examples](#examples)
  * [Creating Files from Wikilinks](#creating-files-from-wikilinks)
* [Map Links](#map-links)
* [LaTeX Math Support](#latex-math-support)
  * [Syntax](#syntax-1)
  * [Escaping Dollar Signs for Currency](#escaping-dollar-signs-for-currency)
  * [Example](#example)
* [Objects and Custom Types](#objects-and-custom-types)
  * [Defining Your Own Types (Types Editor)](#defining-your-own-types-types-editor)
    * [Opening the Types Editor](#opening-the-types-editor)
    * [Adding, Renaming, and Deleting Types](#adding-renaming-and-deleting-types)
    * [Adding and Arranging Properties](#adding-and-arranging-properties)
    * [Property Types](#property-types)
    * [Saving Your Changes](#saving-your-changes)
    * [Naming Rules](#naming-rules)
  * [Inserting an Object into a Document](#inserting-an-object-into-a-document)
  * [How Objects Are Displayed](#how-objects-are-displayed)
    * [When There Is No Card](#when-there-is-no-card)
    * [Invalid Front Matter](#invalid-front-matter)
  * [Changing a Type Later](#changing-a-type-later)
* [AI Chat](#ai-chat)
  * [Starting a Chat](#starting-a-chat)
    * [Saving the Chain-of-Thought](#saving-the-chain-of-thought)
  * [Continuing a Chat](#continuing-a-chat)
  * [Viewing a Conversation](#viewing-a-conversation)
  * [Changing an Earlier Prompt](#changing-an-earlier-prompt)
  * [Benefits of Folder-based Chat History](#benefits-of-folder-based-chat-history)
    * [1. Complete Transparency](#1-complete-transparency)
    * [2. Full Portability](#2-full-portability)
    * [3. Git-Native Version Control](#3-git-native-version-control)
    * [4. Rich Artifact Responses](#4-rich-artifact-responses)
    * [5. Conversation Search](#5-conversation-search)
    * [6. Human-Readable Without MkBrowser](#6-human-readable-without-mkbrowser)
    * [7. Obvious Ordering](#7-obvious-ordering)
    * [8. Attachment-Native](#8-attachment-native)
    * [9. Export](#9-export)
  * [AI Settings](#ai-settings)
    * [Enable AI Features](#enable-ai-features)
    * [AI Model](#ai-model)
    * [Configuring AI Models](#configuring-ai-models)
    * [Using LM Studio](#using-lm-studio)
    * [Using llama.cpp Directly](#using-llamacpp-directly)
    * [Agentic Mode](#agentic-mode)
    * [Allowed Folders](#allowed-folders)
    * [API keys for cloud providers](#api-keys-for-cloud-providers)
    * [AI Usage Statistics](#ai-usage-statistics)
    * [AI Logs](#ai-logs)
  * [Attaching files with `#file:`](#attaching-files-with-file)
    * [Patterns and wildcards](#patterns-and-wildcards)
    * [What gets sent to the AI](#what-gets-sent-to-the-ai)
  * [AI Rewrite](#ai-rewrite)
    * [Enabling AI Rewrite](#enabling-ai-rewrite)
    * [How to use Rewrite](#how-to-use-rewrite)
    * [AI Interjections (the `<ai>` tag)](#ai-interjections-the-ai-tag)
      * [Tips](#tips-1)
    * [Rewriting a Selection](#rewriting-a-selection)
    * [Full Document Context](#full-document-context)
      * [What it does](#what-it-does)
      * [Requirements](#requirements)
      * [Enabling Full Document Context](#enabling-full-document-context)
    * [Expand Editor](#expand-editor)
  * [AI Personas](#ai-personas)
    * [Configuring Personas](#configuring-personas)
    * [Selecting the Active Persona](#selecting-the-active-persona)
* [Settings](#settings)
  * [Appearance](#appearance)
  * [Files to Ignore](#files-to-ignore)
  * [Calendar Folder](#calendar-folder)
  * [Journal Folder](#journal-folder)
* [Image Viewer and EXIF Metadata](#image-viewer-and-exif-metadata)
  * [Editing EXIF Data](#editing-exif-data)
  * [ExifTool Requirement](#exiftool-requirement)
* [Automatic Markdown-to-HTML Export (Front Matter Autogen)](#automatic-markdown-to-html-export-front-matter-autogen)
  * [How It Works](#how-it-works)
  * [Use Case: Browser Landing Page](#use-case-browser-landing-page)
  * [Technical Details](#technical-details)
* [Calendar](#calendar)
  * [Opening the Calendar](#opening-the-calendar)
  * [Creating Calendar Entries](#creating-calendar-entries)
    * [Adding a Start Time and Duration](#adding-a-start-time-and-duration)
  * [Navigating the Calendar](#navigating-the-calendar)
  * [Jumping to a File](#jumping-to-a-file)
  * [Jumping to a Date from a File](#jumping-to-a-date-from-a-file)
  * [What Gets Scanned](#what-gets-scanned-1)
  * [Recurring Events](#recurring-events)
* [Journal](#journal)
<!-- /TOC -->

# Tab Bar

MkBrowser uses a tab bar at the top of the window to switch between views: **Browse**, **Search**, **Analysis**, **Graph**, **Settings**, **AI Settings**, **AI Models**, **AI Personas**, **Types**, **Tags**, **Calendar**, and **Help**. The Browse tab is always present. The others appear only when they are active (e.g. Search appears after you run a search).

Every tab except Browse has an **×** button next to its label. Clicking it closes the tab and returns you to the Browse view. Closing a tab also discards its associated state (e.g. closing Search clears the results; closing Analysis clears the analysis data).

At the right end of the tab bar, always visible, are the **Journal** button (a clock icon — see [Journal](#journal)), the **System menu** button, the **Back** / **Forward** buttons, and (when you are in a subfolder) **Up Level**.

# Browsing and Editing

**🎬 [Demo Video (with Audio): File Explorer](https://clay-ferguson.github.io/videos/file-explorer/)**

MkBrowser displays your files and folders in a single streamlined list.

## Viewing Content
- **Markdown Files**: Click on any `.md` file to expand it and view its rendered content directly in the list. You don't need to open a separate preview pane.
- **Images**: Click on image files to preview them inline.
- **Folders**: Click on a folder to navigate into it.

## Expand All / Collapse All

When you have several files open (expanded) at once, **Expand All** and **Collapse All** icon buttons appear in the Browse toolbar. Click **Expand All** to open every file in the current folder simultaneously, or **Collapse All** to close them all in one click.

## Hashtag Highlighting

Hashtags in your text (e.g. `#project`, `#urgent`) are highlighted with blue text and a blue border, both in the editor and in rendered Markdown, so they stand out at a glance. In the editor, `#p1` and `#p2` are shown in orange and yellow instead, to flag priorities.

A hashtag is a `#` followed by a letter, then any letters, digits, underscores, or hyphens, with a space or the start of a line before the `#`. So `#todo` and `#a-1` are hashtags, but `#123` and the `#section` in `page#section` are not. Hashtags inside code, math, and link text are not highlighted in rendered Markdown.

To find every file that uses a hashtag, see [Search by Hashtag](#search-by-hashtag).

## Running Shell Scripts

Any file with a `.sh` extension appears in the file tree and can be launched directly from within MkBrowser.

- **Right-click** any `.sh` file in the file tree and choose **Run** to execute it. The script opens in its own terminal window at the operating system level, so you can see its output and interact with it.
- The terminal window stays open after the script finishes: it shows the script's exit status and leaves you at a shell prompt, so the output (and any error that kept the script from running) remains visible until you close the window yourself.

### Suppressing the Terminal Window

If you want the script to run silently in the background without a visible console window, add the following directive somewhere near the top of the script file (typically after the shebang line):

```bash
# Terminal=false
```

When MkBrowser detects this directive, it executes the script without opening a terminal window.

## Editing Files

**🎬 [Demo Video (with Audio): Create File](https://clay-ferguson.github.io/videos/create-file/)**

When a Markdown file is expanded, you can edit its content:
1. Click the **Edit** button (pencil icon) in the top-right corner of the file card.
2. The view switches to a code editor where you can make changes.
3. Press the `Save` button or use `Ctrl+S` to save your changes.
4. Click the **Close** button (X icon) to return to the rendered view.

When a file is saved from the editor, any blank lines at the very start and very end of the file are removed (a file that ends with a line break keeps exactly one). Blank lines elsewhere in the file are left as they are.

### Automatic Heading in New Files

When you create a Markdown file and give it a name, MkBrowser starts it off with that name as a top-level heading. A file named `AI Notes.md` opens in the editor with `# AI Notes` on its first line and the cursor below it, ready for you to type. If you don't want the heading, just delete it.

If you leave the name blank, so the file gets the default date-and-time name (like `2026-12-22--03-22-02-PM.md`), no heading is added and the file starts out empty. Files that aren't Markdown, such as `.txt` files, also start out empty.

### Inserting Links to Other Files

While editing a Markdown file you can quickly insert a link to any other file or folder in the Index Tree without typing the path by hand:

1. In the **Index Tree** panel on the left, right-click the file or folder you want to link to and choose **Copy Path**.
2. In the editor of the Markdown file you're working on, place the cursor where you want the link (or select text to replace).
3. Right-click in the editor and choose **Paste Link**.

**Paste Link** appears in the editor's context menu whenever the clipboard holds the path of an existing file or folder — an absolute path, or one relative to the root folder — so it also works with a path copied from somewhere else. It also works with a heading link copied with the chain-link icon that appears when you hover over a rendered heading.

MkBrowser inserts a Markdown link at the cursor position, with the path computed **relative to the file you are editing** — so you can link to anything in the tree, including files in completely different folders. For example:

```
[notes]( ../reference/notes.md )
```

If the target file is a Markdown file, its front matter `id` property is stored as the link's title (standard Markdown, shown as the link's hover tooltip). If the target has no `id` yet, MkBrowser asks first (**Add ID to Linked File?**): **Add ID & Link** gives the file an id (adding a front matter block if it has none), in any folder — not only Document Mode folders — and links with it; **Plain Link** inserts the link without an id and leaves the file untouched. (A target that is itself open in an editor just gets a plain link.)

```
[notes]( ../reference/notes.md "id:abc123" )
```

Because the id is part of the link itself, the link can be resolved by id even if the file is later renamed or moved. MkBrowser repairs such links automatically: when you click a link whose target no longer exists, it looks for the Markdown file carrying that id, first in the folder the link pointed to and then across the whole root folder, skipping hidden folders and your Ignored Paths. If it finds the file, it opens it and quietly rewrites the link to the file's new location (relative to the document containing the link). If that document is open in the editor at the time, the link is left as-is and repaired on a later click.

If the link's target *does* exist but its front matter `id` doesn't match the id in the link (for example, the original file was renamed and a different file later took its name), MkBrowser still opens it but shows a warning that you may be viewing a different file than the one originally linked. If the file carrying the link's id can be found, the warning names it and offers an **Open Linked File** button. The link is not changed in this case.

Other files — PDFs, images, documents, anything that isn't Markdown — have no front matter, so their id goes in the **file name** instead, after a double hyphen: `report--3D6B20DDF.pdf`. When you **Paste Link** a file whose name has no id yet, MkBrowser asks first (**Add ID to File Name?**), showing the new name: **Add ID & Link** renames the file (carrying along its attachments folder, if it has one) and links to it under the new name; **Plain Link** inserts the link and leaves the file untouched. The link itself is an ordinary link, labelled with the file name minus the id:

```
[report.pdf](../reference/report--3D6B20DDF.pdf)
```

Such a file can be renamed or moved freely **as long as the `--3D6B20DDF` part and the file extension are kept** — `annual-report--3D6B20DDF.pdf` in another folder is still found. When you click a link to it whose target no longer exists, MkBrowser looks for a file whose name carries the same id *and the same extension*, first in the folder the link pointed to and then across the whole root folder (skipping hidden folders and your Ignored Paths), opens it, and rewrites the link just as for Markdown files. A file whose extension was changed is deliberately not matched. If you rename a file in a way that drops or changes its `--ID` or its extension, MkBrowser asks you to confirm (**Remove Link ID?**), since links to it could then no longer repair themselves. Note that adding an id renames the file, so any *other* existing links to its old name are not updated, and that images embedded in a document (`![...](...)`) are not repaired automatically — only links you click.

You can also link to a specific **heading** inside a Markdown file by adding the heading after a `#` at the end of the link. The quickest way is to hover over the heading in the rendered document, click the chain-link icon that appears to its right to copy a link to it, then use **Paste Link** in the editor. You can also paste a link to the file as above, then type the `#` part yourself:

```
[notes — Getting Started]( ../reference/notes.md#getting-started "id:abc123" )
```

The part after `#` is the heading converted to a link-safe form, the same way GitHub does it: lowercased, spaces turned into hyphens, and most punctuation dropped (so `## Getting Started!` becomes `getting-started`). When a file has two headings with the same text, the second gets `-1`, the third `-2`, and so on. Clicking such a link opens the file on its own (single-file mode) and scrolls to that heading. If you later rename the heading, the link still opens the file but no longer scrolls to it.

Image files are inserted as inline images, so they display directly in the rendered document.

You can also link to a **folder**. Clicking a folder link in the rendered Markdown opens that folder in the browser view:

```
[reference](../reference)
```

**Create & Paste File** saves a file from the clipboard next to the Markdown file you are editing and links to it in one step. It appears in the editor's context menu whenever the clipboard holds a file: a file copied in your system's file manager (a PDF, an image, anything), or image data such as a screenshot or an image copied from a web page. MkBrowser always asks for the file name first. For a file copied in the file manager, the dialog starts with that file's own name. Image data has no name, so the dialog starts with just the extension (for example `.png`) and you type the name in front of it; leave it blank to get a timestamped name. Type only the name, never a folder. The file is created in the same folder as the document, with an id added to its name automatically (`diagram` becomes `diagram--3D6B20DDF.png`). If you tick **Save in Attachments Folder** below the name, the file goes into an `attachments` subfolder of the document's folder instead, which is created if it doesn't exist yet, and the link points there (for example `![diagram.png](attachments/diagram--3D6B20DDF.png)`). MkBrowser remembers the checkbox setting for the next time. Either way, the link is inserted at the cursor just as **Paste Link** would insert it: an image is shown inline, and anything else gets an ordinary link labelled with the name minus the id. If you copied a file in the file manager, **Paste Link** may appear as well: it links to the original file where it is, while **Create & Paste File** saves a copy beside your document.

```
![diagram.png](diagram--3D6B20DDF.png)
```

If the path contains spaces, the link target is wrapped in angle brackets (standard Markdown) so the spaces can stay as they are:

```
[HUMAN]( <../Job Interview Thread/HUMAN.md> )
```

### Inserting Objects

While editing a Markdown file, click the **Insert Object** button (the cube icon on the editor's toolbar, just left of the **Editing actions** menu button) and pick a type to turn the file into a record of one of your custom types (a contact, a book, …): the type's empty properties are added to the file's front matter. See [Objects and Custom Types](#objects-and-custom-types).

### Removing a Property or Tag

While editing a Markdown file, each property pill and tag pill shown above the editor ends in a small **×**. Click it to remove that property or tag from the file's front matter. It happens immediately, with no confirmation, and is part of your unsaved edit: **Save** writes it to the file, and closing the editor without saving puts it back. (While the [Tag Picker](#tag-picker) is open, the tag pills are hidden, so remove a tag there by un-checking it. And while **Show Properties** is on, no pills are shown above the editor at all, since the front matter is right there in the editor to edit directly.)

### Editor Keyboard Shortcuts

While the code editor has focus, the following keyboard shortcuts are available:

| Shortcut | Action |
|----------|--------|
| `Esc` | Exit editing — only works if you have **not** made any changes to the file. |
| `Ctrl+Q` | Abandon editing — discards all unsaved changes and exits without prompting. |
| `Ctrl+S` | Save and exit — saves your changes to disk and returns to the rendered view. |
| `Ctrl+T` | Insert the current date and time at the cursor. |
| `Ctrl+D` | Insert the current date at the cursor. |
| `Ctrl+Enter` | Toggle a task-list item (Markdown files only) — see [Task Lists](#task-lists). |

### Thesaurus

While you are writing, MkBrowser can show synonyms for the word your cursor is in, as a strip of clickable words along the bottom of the editor. It works entirely offline — no internet connection and no AI are involved.

**Turning it on.** The thesaurus is **off by default**. To enable it, click the **Editing actions** menu button (the ☰ button just left of **Cancel** / **Save** while editing) and choose **Thesaurus**. A check mark beside **Thesaurus** shows it is on; choose it again to turn it back off. The setting is remembered between sessions.

The menu item is available (not greyed out) only where the strip can actually be shown:

- You must be editing a file that you opened **by itself** — by clicking it in the **Index Tree** panel, by clicking it in the **Search Results** tab, or with **View File** in the file's menu. The strip is not shown for the inline editors in the normal folder listing.
- The file must be prose (Markdown or text). Source-code files don't offer it.

**Using it.** Click a word, or just stop typing for a couple of seconds, and the synonyms for that word appear. Move the cursor to another word and the list follows along. There is nothing to press — the list refreshes on its own whenever you pause.

**Clicking a word inserts it — it never replaces anything.** Clicking a synonym drops it into your document immediately *after* the word you were on, and leaves your original word alone. So `the witness replied` plus a click on `answer` gives you:

```
the witness replied answer
```

You then delete whichever of the two you don't want. This is deliberate: nothing you click can ever destroy text you wrote, and you get to see both words side by side before choosing. The insertion is an ordinary edit, so `Ctrl+Z` undoes it and the file saves normally.

**Inflected words.** The thesaurus is organized by root words, so putting the cursor on `walked` looks up `walk`. When that happens, a small label at the start of the strip shows you which word the synonyms actually came from. That label is a reminder that the suggestions are in their base form — clicking `stride` on `walked` inserts `stride`, not `strode`, and you fix the ending as you delete the original word. When the word you're on has its own entry, no label is shown.

**Long lists.** The word list is broad rather than curated, so common words can return hundreds of synonyms — single words come first, followed by multi-word phrases, alphabetically within each group. The strip is capped at a few rows tall and scrolls if there are more; it never grows to take over the editor. Because the lists aren't ranked by relevance, expect some odd or archaic entries mixed in — the trade-off is that you get far more options than a typical built-in thesaurus offers.

## Automatic Table of Contents Generation

MkBrowser can automatically generate and maintain a **Table of Contents** for any Markdown file. All you need to do is place the following HTML comment anywhere in your file:

```
<\!-- TOC -->
```

That's it. Whenever you save the file, MkBrowser will replace that placeholder with a fully generated table of contents, using every heading in the document, at every level (`#` through `######`). The result looks like this:

```
<\!-- TOC -->

* [Introduction](#introduction)
* [Getting Started](#getting-started)
  * [Installation](#installation)
  * [Configuration](#configuration)
* [Advanced Usage](#advanced-usage)

<\!-- /TOC -->
```

On your next save, MkBrowser will regenerate the TOC in place, keeping it in sync with any heading changes you made.

**While editing**, the full TOC block is hidden — the editor shows only the original `<\!-- TOC -->` placeholder so it stays out of your way. The complete TOC is restored as soon as you save.

If your file has no `<\!-- TOC -->` comment, or has no headings at all, the file is saved unchanged.

## Tag Picker

**🎬 [Demo Video (with Audio): Working with Custom Hashtags](https://clay-ferguson.github.io/videos/hashtags-demo/)**

While editing a Markdown file, a **tag picker** appears below the editor. You can use it to quickly add or remove hashtags from the file you are editing without typing them by hand. Tags are added into the `tags` property of the Markdown front matter, creating a front matter section as necessary. This is identical to the way Obsidian stores tags.

- **Checked** tags are already present in the file's front matter and are highlighted in blue.
- **Unchecked** tags are not currently in the content.
- Clicking an unchecked tag **adds** it to the front matter tags list.
- Clicking a checked tag **removes** it from the tags list.
- **Hover** over any tag to see its description.

The checkboxes stay in sync with the editor as you type, so you can freely mix typing and clicking.

### Category behavior

Tags are organised into **categories**. Within a category the picker behaves like a set of radio buttons — selecting one tag automatically deselects any other tag that was previously selected in the same category. This keeps mutually-exclusive choices (e.g. priority: `#p1`, `#p2`, `#p3`) tidy without manual cleanup.

The special category named **`all`** is an exception to this rule. Tags inside an `all` category act as independent checkboxes: any number of them can be selected simultaneously. Use this category for general-purpose tags that are not mutually exclusive.

### Hierarchical tags

Specific tags you only use now and then (like `vaccine`) don't need to clutter the picker all the time. In the **`all`** category you can give a tag a dotted name in the Tags Editor, such as `medical.vaccine`. This defines two separate tags, `medical` and `vaccine`. The picker shows only `medical` at first. Once you select `medical`, a `vaccine` pill appears right after it. Sub-tag pills like this one have a gray border while unselected, and a gray (instead of blue) background once selected. The tag pills shown above a rendered Markdown file use the same order as the picker (so a sub-tag follows its parent) and the same gray background for sub-tags. Tags that aren't defined in the Tags Editor come last.

- The dotted name exists only in the Tags Editor. The file's front matter gets the individual tags (`medical`, `vaccine`), never `medical.vaccine`.
- Definitions that share a first part are grouped: `medical.vaccine` and `medical.appointment` both appear under `medical` once it is selected.
- You can nest as deeply as you like (`a.b.c`): each level appears once the level before it is selected.
- If the same tag sits under several parents (`medical.vaccine` and `travel.vaccine`), it appears once, as soon as any of its parents is selected.
- Unselecting a parent doesn't remove its children from the file. A selected tag always stays visible so you can still uncheck it.
- A row's description is the tooltip for its last part (`vaccine`). To give `medical` its own tooltip, also add a plain `medical` row.

Dotted names are only allowed in the `all` category, because the other categories pick just one tag each.

### Managing your hashtag library (Tags Editor)

You can define the full set of available hashtags — and how they are organised — in the **Tags Editor**. Open the **System menu** (the ☰ button at the top right of the window) and choose **Tags**. A **Tags** tab opens. Like the other tabs, it can be closed with its **×** button; any unsaved edits are kept if you close it and open it again later in the same session.

The Tags Editor is split into two panes:

- **Left pane — Categories**: lists all your tag categories in alphabetical order. Click a category to select it and see its tags on the right.
  - **Add Category**: click the ＋ icon at the right end of the **Categories** header to create a new category. The name field opens immediately for you to type the category name. Press `Enter` or click away to confirm; press `Esc` to cancel.
  - **Rename**: hover over a category row and click the pencil icon (✎) that appears, then edit the name inline.
  - **Delete**: hover over a category row and click the ✕ button. A category can only be deleted when it has no tags; remove all tags from it first.

- **Right pane — Tags**: a table of the tags in the selected category, one row per tag, in their saved order.
  - Each tag has a **Tag** name (the `#` prefix is added automatically) and an optional **Description** that appears as a tooltip in the picker.
  - **Edit a cell**: click it (or press `Enter` or `F2` while it has keyboard focus) to edit its text. Press `Enter` or click away to confirm, or `Esc` to cancel. `Tab` and `Shift+Tab` confirm and move to the next or previous cell.
  - **Add Tag**: click the ＋ icon at the right end of the pane's header to add a new row, with its name cell ready for typing.
  - **Delete a tag**: hover over a tag row and click the ✕ button that appears on the right.
  - A tag name that is a duplicate, or that is empty while the tag has a description, is outlined in red as soon as you confirm it. Hover over it to see why.
  - A dotted ([hierarchical](#hierarchical-tags)) tag name is also outlined in red if it's used outside the `all` category, or if any part of it is empty or isn't a valid hashtag (each part must start with a letter and contain only letters, digits, `_` or `-`).

Edits are not saved until you click **Save**. While there are unsaved edits, the bottom of the editor shows **Unsaved changes**. Click **Revert** (and confirm) to discard them and go back to what was last saved. Validation prevents saving if any category or tag name is empty, if two categories share the same name, if a category contains duplicate tag names, or if a dotted tag name breaks the rules above. Once saved, the tag picker in any file you are editing shows the updated hashtags.

## Renaming
You can rename any file or folder:
- **Right-click**: Right-click the file or folder's row in the Browse view to edit its name in place. (This doesn't work on a file while its editor is open.)
- **Index Tree**: Right-click the item in the Index Tree panel and choose **Rename**.
- Enter the new name and press `Enter` to confirm, or `Esc` to cancel.

## File Operations (Cut, Copy, Paste, Delete)
You can manage your files using the application menu or keyboard shortcuts.
- **Selection**: 
    - Click the checkbox next to any file or folder to select it.
    - Select multiple items to perform batch operations.
    - Use **Select All** from the **Edit** menu to select all items in the current folder.
- **Delete**: 
    - Select items and click the **Trash** icon or press the `Delete` key.
- **Cut/Paste**:
    - Select items and choose **Cut** from the **Edit** menu to move files.
    - Navigate to the destination folder and choose **Paste**.

## Make Folder (Wrap a File in a Folder)
Sometimes a single file grows into a topic that needs room for related material. **Make Folder** turns a file into a folder of its own in one step: hover over any file (not a folder), click its **More actions** (☰) button, and choose **Make Folder**.

MkBrowser creates a new folder named after the file — without its extension — right next to it, and moves the file inside. For example, `Projects/My New Bike.md` becomes `Projects/My New Bike/My New Bike.md`. MkBrowser then browses into the new folder, with the moved file highlighted, so you can add other files to it right away.

- If the file has attachments, its `.attach` folder moves into the new folder along with it.
- In [Document Mode](#document-mode), the new folder takes the file's place in the document order, so nothing jumps to the end of the list.
- Bookmarks pointing at the file are updated to its new location.
- If a file or folder with that name already exists, nothing is changed and an error is shown.

## Navigating Folders

### Recent Folders

MkBrowser remembers the last 10 folders you opened with **Open Folder** in the File menu. Click the **application logo** (top-left corner) to open the File menu — those folders are listed there, most recently opened first. Only **Open Folder** adds to this list; simply browsing into a folder does not. If the folder you are currently browsing is in the list, it appears grayed out with a **current** pill next to it. Click any other entry to jump back to it immediately. If the folder is inside the current root it navigates there directly; otherwise it reopens MkBrowser with that folder as the new root.

### Up Level

When you have drilled into a subfolder, an **Up Level** button appears in the top-right of the tab bar. Clicking it navigates to the parent folder and highlights the subfolder you just came from, so you can see it in context.

### Browsing to a Folder from the Index Tree

Clicking a folder in the **Index Tree** only expands or collapses it. To show the folder in the browse view, do either of these:

- Hold **Ctrl** and click the folder. It stays expanded or collapsed as it was.
- Right-click the folder and choose **Browse**.

### Opening a Folder in Your System's File Manager

There are two ways to open a folder in your operating system's own file manager (Nautilus on Ubuntu, for example):

- **Browse view**: Hover over the folder, click its **More actions** (☰) button, and choose **Open with OS App**.
- **Index Tree**: Right-click the folder, then hold **Ctrl** while clicking **Browse**. Without Ctrl, **Browse** shows the folder in MkBrowser as usual. Ctrl makes no difference when you right-click a file.

## Drag and Drop

In addition to Cut/Paste, you can move a single file or folder by dragging and dropping it onto a destination folder. The file or folder **icon** is the drag handle: click and hold an icon, then drag it onto a target. When you release, the item is moved into that folder on disk.

Dragging works in both directions between the **folder tree** (the panel on the left) and the **browse view** (the main panel), and you can also drop onto the **breadcrumbs** at the top of the browse view:

- **From the browse view → the tree**: drag a file or folder icon in the main panel and drop it onto any folder in the tree.
- **From the tree → the browse view**: drag a file or folder icon in the tree and drop it onto any folder shown in the main panel.
- **Onto the breadcrumbs**: drop onto any segment of the breadcrumb path (including the home/root icon) to move the item into that folder. This is a quick way to move an item "up" into a parent of the folder you're currently browsing.

- **Onto a file**: drop onto a file row in the main panel to make the item an **attachment** of that file (see [File Attachments](#file-attachments)). The file's `.attach` folder is created automatically if needed.

As you drag, an outline of the item follows the cursor, and the folder you're hovering over is highlighted to show where the item will land. The destination folder's contents refresh automatically wherever the change is visible.

## Symbolic Links

A file or folder that is a **symbolic link** (a link pointing to another file or folder) shows a small light-gray circle with an arrow pointing up and to the right after its name. You see it in the browse view, in the folder tree, and in the breadcrumb path at the top of the browse view: each folder in the path that is a link shows the badge after its name, and when the root folder itself is a link the badge appears next to the home icon. Hover over it to see "Symbolic link". Hover over the item's name to see where the link points: the flyover includes a line like `Link to: projects/original.md`, giving the original's location relative to the root folder (the folder the home icon in the breadcrumbs takes you to). An original outside the root folder is shown by its full path. On a file in the browse view, that line comes after the file's usual flyover (such as its created and modified dates); on folders and in the folder tree, it is the whole flyover. The item otherwise looks and works like the file or folder it points to: a linked folder opens like a folder, and a linked Markdown file renders like any Markdown file.

A link whose original no longer exists is a broken link, and is marked differently (see [Broken Links](#broken-links)).

Symbolic links exist on Linux, macOS and Windows. Windows `.lnk` shortcuts and macOS Finder aliases are ordinary files, not symbolic links, so they don't get the badge.

### Opening a Link's Original

To go to the file or folder a link points to, choose **Open Symlink** (only links have this item). In the folder tree, right-click the link. In the browse view, hover over the link, click its **More actions** (☰) button, and it's the first item. A linked folder opens in the browse view as that folder's listing, just like **Browse** does. A linked file opens on its own, in single-file mode, just like clicking a file in the tree. The folder tree itself doesn't move.

If the original is outside the root folder (the folder the home icon in the breadcrumbs takes you to), it isn't opened; a message tells you where the link points instead.

### Creating Symbolic Links

You can make a link to any file or folder from the folder tree, on Linux and macOS:

1. Right-click the file or folder you want to link to and choose **Copy Symlink**. Nothing changes on disk yet; the app just remembers your choice. Copy Symlink is greyed out on an item that is itself a link: copy the original instead, so a link never points at another link.
2. Right-click the folder where the link should go and choose **Paste Symlink**. The menu item shows the name of the item you copied.

The link gets the same name as the item it points to, and shows the link badge. Only the link is created: the original file or folder stays where it is, untouched. After the paste, the app forgets the copied item, so to make another link, copy again.

**Paste Symlink** is greyed out until you have copied something. It also stays greyed out on the folder that already holds the copied item (the link would need the same name), and, when you copied a folder, on that folder and every folder inside it, since a folder that contains a link to itself would be endlessly deep. If the destination already has something with that name, the paste is refused with a message and nothing is changed; the copied item stays remembered, so you can paste it somewhere else.

If you rename the copied item (or a folder above it) before pasting, the paste links to it under its new name. If you delete it, the app forgets it.

The link records the full path of the item it points to, so you can move the link itself around freely. If the original is later moved, renamed or deleted, the link breaks (see [Broken Links](#broken-links)).

Deleting a link from the app deletes only the link, never the file or folder it points to.

Copy Symlink and Paste Symlink are not offered on Windows, where creating symbolic links needs administrator rights or Developer Mode.

### Broken Links

A link whose original has been moved, renamed or deleted is **broken**. Broken links stay visible, so you can find and remove them: instead of the gray link badge, a broken link shows a bright red warning triangle after its name, in both the folder tree and the browse view. Hover over the name to see where the link used to point.

In the browse view, a broken link has no content. In its place is a red box reading **Symlink Target not found**, with the missing original's location underneath. With the original gone there is nothing to open, edit or move, so the only action offered is **Delete** (the trash can button that appears when you hover over the row). In the folder tree, right-clicking a broken link offers only **Browse** and **Delete**.

Since there is no way to tell whether a broken link used to point to a file or a folder, broken links are always shown as files.

# Bookmarks

Bookmarks give you quick access to frequently visited files and folders. They are managed from the **Index Tree** panel on the left side of the Browse view.

## Adding a Bookmark

Hover over any file or folder in the browse list, click its **More actions** (☰) button, and choose **Add Bookmark**:

1. A dialog appears asking you to give the bookmark a name. The item's filename is pre-filled as a default.
2. Enter a name and click **Save** (or press `Enter`).

To bookmark the folder you are currently browsing, open the **Edit** menu and choose **Bookmark** (the top item). The same naming dialog appears, pre-filled with the folder's name. The item is disabled when the current folder is already bookmarked.

## Removing a Bookmark

For a bookmarked item, the same menu shows **Remove Bookmark** instead. Choosing it removes the bookmark immediately — no confirmation required.

## Navigating with Bookmarks

Click the **Bookmarks** button (bookmark icon) at the top of the **Index Tree** panel to open the bookmarks menu. It lists all bookmarks that fall under the current root folder, sorted alphabetically. Click any entry to navigate directly to that file or folder.

If a bookmarked path no longer exists on disk, MkBrowser removes it automatically and shows a notice.

## Renaming and Deleting Bookmarks

Hover over any bookmark in the menu to reveal two icon buttons on the right:

- **Pencil icon** — opens a dialog to rename the bookmark.
- **Trash icon** — deletes the bookmark immediately.

# Edit Menu Features

The **Edit** menu provides a set of tools for managing and manipulating your files and selections. Below are the main features available:

## Bookmark
Bookmarks the folder you are currently browsing. A dialog lets you name the bookmark before saving it. See [Adding a Bookmark](#adding-a-bookmark).

## Undo Cut
Restores items that were previously marked as "cut" (for moving) back to their original state, cancelling the pending move operation. Use this if you change your mind after cutting items but before pasting them. The **Undo Cut** button appears in the toolbar whenever you have items marked as cut.

## Select All
Selects all files and folders in the current directory, making it easy to perform batch operations like cut, copy, or delete.

## Unselect All
Clears all current selections in the file list, so no items remain selected.

## Split
See [Split and Join](#split-and-join) for full details. Splits a single text or Markdown file into multiple files wherever a delimiter you choose occurs (by default, at every blank line). The new files are named with numeric suffixes to preserve order.

## Join
See [Split and Join](#split-and-join) for full details. Combines two or more selected text or Markdown files into a single file, with blank lines (or a delimiter you choose) between each file's content. The result is saved to the alphabetically first file, and the others are deleted after joining.

## Replace in Files
See [Replace in Files](#replace-in-files-1) for details. Opens a dialog to search and replace text across all `.md` and `.txt` files in the current folder and subfolders.

## Cut and Paste

The **Cut** operation allows you to move files and folders to a new location. To use it:

1. Select one or more items in the Browse view by clicking the checkboxes next to each file or folder.
2. When items are selected, a **Cut** button appears at the top of the page. Click it to mark the selected items for moving.
3. Once items have been cut, various **Paste** icons will appear throughout the application—anywhere a folder is a valid paste destination.
4. Click a **Paste** icon next to your desired destination folder to move the cut items there.

**Notes:**
- You can only paste into folders where the operation is valid (e.g., not into the same folder the items came from, and not if it would create duplicates).
- After pasting, the items are moved to the new location and removed from their original folder.
- If you change your mind after cutting but before pasting, use the **Undo Cut** toolbar button to cancel the operation.

## Delete

The **Delete** operation lets you remove files and folders from your workspace. There are two ways to delete:

1. **Single item:** Click the **Delete** (trash) icon next to any file or folder to delete just that item.
2. **Multiple items:** Select multiple items using the checkboxes, then click the **Delete** button that appears at the top of the page when items are selected. All selected items will be deleted in one action.

**Notes:**
Deleted files go into your operating system trash bin rather than being permanently deleted.

## Split and Join

MkBrowser provides **Split** and **Join** operations to help you break apart large files or combine multiple files into one. These features work with text (`.txt`) and Markdown (`.md`) files.

**🎬 [Demo Video (with Audio): Split and Join Files](https://clay-ferguson.github.io/videos/split-and-join-demo)**

### Split

The **Split** feature divides a single file into multiple smaller files wherever a delimiter occurs.

**How to use Split:**

1. Click the checkbox next to the text or Markdown file you want to split (select exactly one file).
2. Open the **Edit** menu and choose **Split**.
3. The **Split Options** dialog asks for the **Split Delimiter**: the text to split the file at. Type `\n` for a newline; every other character is matched exactly. The default, `\n\n`, splits at every blank line, so each paragraph becomes its own file. `\n---\n` splits wherever `---` is on a line by itself.
4. Click **Split**.

**What happens:**

- Each section becomes a new file with an incrementing number: `my-notes-00.md`, `my-notes-01.md`, `my-notes-02.md`, etc. The numbered suffixes ensure files sort alphabetically in the correct order.
- The original file is deleted once every part has been written.
- If the file has front matter, it stays at the top of the first part (`-00`), so the file's id and other properties travel with it.
- If something goes wrong partway through, the parts written so far are removed and the original is left as it was.

**Example:**

If you have a file `chapter.md` with this content:

```
# Part One

This is the first section.

---

# Part Two

This is the second section.

---

# Part Three

This is the third section.
```

Splitting it with the delimiter `\n---\n` gives you three files:
- `chapter-00.md` containing "# Part One..."
- `chapter-01.md` containing "# Part Two..."
- `chapter-02.md` containing "# Part Three..."

**Requirements:**
- Exactly one file must be selected.
- The file must be a `.txt` or `.md` file.
- The file must contain the delimiter at least once.
- No file with one of the new numbered names may already exist.

### Join

The **Join** feature combines multiple files into a single file.

**How to use Join:**

1. Click the checkboxes next to two or more text or Markdown files you want to combine.
2. Open the **Edit** menu and choose **Join**.
3. The **Join Options** dialog offers two options:
    - **Join Delimiter**: text placed between each pair of files, with a blank line on each side, so `---` becomes a horizontal rule. Type `\n` for a newline. Leave it empty to separate the files with just blank lines.
    - **Include Filenames**: puts each file's name, in bold, on its own line above that file's content.
4. Click **Join**.

**What happens:**

- Files are sorted alphabetically by filename before joining.
- The content of all files is concatenated, separated by your delimiter, or by two blank lines (`\n\n\n`) when you leave it empty.
- The combined content is written to the alphabetically first file.
- The other files are deleted (only after verifying the write succeeded).

**Example:**

If you select these three files:
- `notes-00.md` (content: "First part")
- `notes-01.md` (content: "Second part")
- `notes-02.md` (content: "Third part")

After joining, only `notes-00.md` remains, containing:

```
First part


Second part


Third part
```

**Requirements:**
- At least two files must be selected.
- All selected items must be files (not folders).
- All files must be `.txt` or `.md` files.

**Safety:** The Join operation verifies that the combined content was written correctly by checking the file size before deleting the other files. This ensures no data is lost.

# File Attachments

MkBrowser lets you associate files — images, PDFs, spreadsheets, or any other files — directly with another file. These associated files are called **attachments**, and they live in a special folder that MkBrowser automatically recognizes. Any file can own attachments, not just Markdown ones: an image, a PDF or a spreadsheet can have its own attachments too.

## How Attachments Work

For any file named, for example, `my-notes.md`, you can create a companion folder named `my-notes.md.attach` in the same directory. MkBrowser will treat everything inside that folder as an attachment belonging to `my-notes.md`. The rule is the same for every file type — `diagram.png` uses `diagram.png.attach`, `report.pdf` uses `report.pdf.attach` — because the whole filename, extension included, gets the `.attach` suffix. In **Document Mode**, attachments are displayed inline, directly below their associated file, so it is easy to see what belongs together.

## Adding Attachments

There are several ways to add attachments. With every one of them, MkBrowser automatically creates the `.attach` folder if it does not already exist.

**From the file's menu.** Hover over any file — Markdown, image, text, PDF or anything else — and click its **More actions** (☰) button. The three attach items are at the bottom of the menu, below a divider:

- **Attach: Existing File** opens your system's file picker. The file you choose is **moved** (not copied) into the attachment folder, so it disappears from its original location. If the attachment folder already contains a file with the same name, nothing is moved and an error is shown. If you cancel the picker, nothing changes.
- **Attach: Clipboard** saves whatever is on the clipboard (an image or text) as a new, timestamp-named file in the attachment folder.
- **Attach: New Markdown** creates a brand-new, empty Markdown attachment and opens it in the editor immediately, so you can start typing and click **Save**. The file is given a timestamp-based name; rename it afterwards with the **Rename** button if you want a different one. Use this when the attachment doesn't exist yet — the other two items attach something you already have.

**By drag and drop.** Drag any file or folder by its icon and drop it onto a file row. The item is moved into that file's attachment folder. See [Drag and Drop](#drag-and-drop).

**By cut and paste.** This is handy for attaching several files at once:

1. Select the files you want to attach by clicking their checkboxes.
2. Click the **Cut** button that appears at the top of the page to mark them for moving.
3. Navigate to the folder that contains the Markdown file you want to attach them to.
4. Click the **paperclip** icon that appears next to the Markdown file. (The paperclip is offered on Markdown files only; to attach cut items to a file of another type, paste them into its `.attach` folder, or drag them onto its row.)

Once the `.attach` folder exists, a **Paste** icon appears directly on it, so you can paste additional files into it at any time using the normal paste workflow.

## Renaming

If you rename a file using the rename button, MkBrowser automatically renames its `.attach` folder to match, so the association is never broken.

## Viewing Attachments

In **Document Mode**, the contents of any `.attach` folder are shown inline below their associated file, indented to indicate they belong to it. The folder name itself is hidden when you are not in edit mode, keeping the view clean. In a normal (non-Document Mode) folder, the `.attach` folder appears as a regular folder in the file list.

Images among the attachments follow the toolbar's **Image columns** setting, just like the images in the folder itself: with 2, 3 or 4 columns chosen, attached images sit side by side in that many columns, and other attachments each take a full row.

# Document Mode

**🎬 [Demo Video (with Audio): Document Mode](https://clay-ferguson.github.io/videos/document-mode/)**

Document Mode lets you treat any specific folder as a structured document, where each file (or subfolder) in that folder represents a block of content, in the context of a larger document, represented by the whole folder. Instead of files/folders appearing in some arbitrary filesystem order, `Document Mode` gives you full control over the sequence — so you can arrange your content exactly as it should read as a "Document". This block-based approach to editing will be familiar to people who have used Jupyter Notebooks because it's a similar concept.

This is useful any time a folder represents something with a meaningful order: a book where each chapter is a file, a course where each lesson is a subfolder, a report broken into sections, or any collection where sequence matters.

## Enabling Document Mode

1. Navigate into the folder you want to treat as a document.
2. Open the **Edit** menu (the Edit button in the toolbar).
3. Click **Enable Document Mode** at the bottom of the menu.

MkBrowser will immediately switch the folder into Document Mode, and a small light-gray **DOC** pill appears after the folder path at the top of the view whenever you are browsing it or viewing one of its files on its own. A hidden file named `.INDEX.yaml` is created in that folder — this file records and maintains the display order of all the entries. You don't need to edit this file directly; MkBrowser manages it for you automatically. Once Document Mode is enabled you will no longer see the "Sort" menu because files are treated like paragraphs in a document and are in a fixed order defined by you. If you want to to back to making the folder behave like a normal folder (not a Document) then you must manually delete the `.INDEX.yaml` file from your file system, which you can safely do, and the only thing you will lose is the ordering of the files, which you no longer want.

## Editing Mode

By default, Document Mode displays your content in a read-only view. To reveal the controls for rearranging and creating content, enable editing:

- Check the **Edit** checkbox in the folder's toolbar.

With editing enabled, the following controls appear on each entry:

- **Move Up** (arrow up icon): Moves the file or folder one position earlier in the document order.
- **Move Down** (arrow down icon): Moves the file or folder one position later.
- **Ctrl + Move Up**: Moves the entry all the way to the top of the list in one click.
- **Ctrl + Move Down**: Moves the entry all the way to the bottom of the list in one click.

## Inserting New Files and Folders

When editing is enabled, **insert bars** appear between every pair of entries (and at the very top of the list). Each insert bar has two icon buttons:

- **Create File here** — opens the new-file dialog and inserts the file at that exact position.
- **Create Folder here** — opens the new-folder dialog and inserts the folder at that position.

In either dialog you can leave the name blank to get a default date-and-time name.

This lets you add new content at any point in the document without having to move things around afterwards.

The toolbar's **Image columns** setting works in Document Mode too. When images are shown side by side in columns, each image has its own insert buttons, right-aligned just below it, so you can still insert a file or folder after any image. Inserting something that isn't an image between two images splits the columns there, just as it does in any folder.

## Disabling Document Mode

If you want to go back to treating the folder as ordinary files — with normal sort options — you can disable Document Mode by deleting the `.INDEX.yaml` file from the folder.

You can do this from within MkBrowser (enable editing, then delete the file using the trash icon) or from your operating system's file manager or terminal. Once `.INDEX.yaml` is gone, the folder returns to standard sort behavior.

# Searching

**🎬 [Demo Video (with Audio): Search](https://clay-ferguson.github.io/videos/search/)**

MkBrowser includes a powerful search feature to help you find content across your notes.

## Using Search
A search always covers the folder you are currently browsing **and all of its subfolders**. Anything matching your [Files to Ignore](#files-to-ignore) setting is skipped.

1. Click the **Search** button in the Browse view toolbar.
2. Enter your search query. Literal and wildcard searches ignore upper/lower case. The **Search** button stays disabled while the query is empty, unless **Tags** or **Types** are entered or **Timeline** is checked (see [Find Recent Edits](#find-recent-edits)).
    - **Tags**: Optionally, list front matter tags (the ones the [Tag Picker](#tag-picker) adds) separated by commas, such as `purchased, p1, important`. Only files that have **every** listed tag are found. Put `!` in front of a tag to find only files that **don't** have it: `purchased, !returned` finds purchased files that were not returned. Upper/lower case and a leading `#` are ignored, but the whole tag name must match (`todo` doesn't match a `todos` tag). Tags are combined with everything else in the dialog — a file must match the query (in any Search Mode) *and* the tags — and you can leave the query empty to search by tags alone. Tags are read from the file contents, so this box is disabled unless **File Contents** is checked; when **File Names** is also checked, a file that matches by name must still have the tags.
    - **Types**: Optionally, enter one or more [object type](#objects-and-custom-types) names separated by commas, such as `todo` or `todo, person`, to find only Markdown files whose front matter `type` property is **any** of those types (`todo, person` finds both todos and people). Upper/lower case is ignored (`Todo` finds `type: todo`). When a type is entered, only `.md` files are searched (not `.txt` files or images). Like **Tags**, it is combined with the query and the tags, the query can be left empty, and it needs **File Contents** checked.
3. Choose your search options:
    - **Search Target**: two checkboxes, which can be checked independently (at least one must be checked to search). **File Contents** alone is the default.
        - **File Contents**: A file is a match if your text is found in its **contents**. Contents are read from `.md` and `.txt` files (plus image EXIF metadata when that option is checked).
        - **File Names**: Alone, matches names only — including **folder** names as well as files of every type — and never reads any file contents.
        - **Both**: A file is a match if your text is found in its **contents** *or* in its **file name**. The file-name half of the match applies to **every** file regardless of extension — so a `.pdf` or `.zip` whose name contains your text is found too. Folder names are not matched. Results that matched on the file name are sorted along with the others by your chosen sort order.
    - **Search Mode**: 
        - **Literal**: Exact text match.
        - **Wildcard**: Use `*` to match any characters (e.g., `intro*duction`); in file contents each `*` spans up to 25 characters. With only **File Names** checked, the pattern must match the **whole** name, like a file glob: `*.md` finds names ending in `.md` (but not `notes.md.bak`), and `note-*` finds names starting with `note-`.
        - **Advanced**: Use custom predicate functions (see below). Note that Advanced expressions are evaluated against file **contents only** — they never match on file names.
    - **Search Image EXIF**: Also searches the EXIF metadata (camera details, descriptions, and so on) of image files — `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.bmp`, `.ico`, `.tiff`, `.tif` and `.avif`. Only available when **File Contents** is checked.
    - **Timeline**: Searches only the 500 most recently modified files. With **File Contents** checked, those are the 500 newest `.md` and `.txt` files (plus images when **Search Image EXIF** is checked), and any name and contents matching happen within them — so other file types, like a `.pdf`, aren't matched by name while this option is on. With only **File Names** checked, they are the 500 most recently modified files and folders of any type. When **Sort By** is **Best Date**, the 500 are instead the ones with the newest [best dates](#best-date).
    - **Order**: **Sort By** (File Modification Time, Best Date, File Name, or Custom) and **Direction** (DESC or ASC) set the order of the results. The order also decides which results are kept when a search finds more than 500 files (see [Search Results](#search-results)).
        - **Best Date**: Orders the results by each file's [best date](#best-date): a date at the start of its name, else its front matter `due` or `date` (timed by `start`), else its modification time. This is the order **Tools → Timeline** uses.
        - **Custom**: Shows a **Sort expression** box where you enter a JavaScript expression, such as `ts(p.due)`, and the results are ordered by its value for each file, plus an optional **Column title** box for the heading of that value's column in the results. Custom works with every Search Mode, not just Advanced. See [Custom Sort Order](#custom-sort-order).
    - **Columns**: Extra columns for the results table.
        - **Tag Category Columns**: Optionally, list [tag categories](#category-behavior) separated by commas, such as `priority, all`, to add a column for each one to the results, showing each file's tags in that category. See [Tag Category Columns](#tag-category-columns).
        - **Properties**: Optionally, list front matter property names separated by commas, such as `type, due`, or just `*` for all of them, to add a column for each one to the results, showing each file's value. See [Property Columns](#property-columns).
4. Click **Search** (or press `Enter` in the search text box). The matching files are listed in the **Search Results** tab. Click a file in the list to open it **by itself** in the Browse view (the same single-file view you get from clicking a file in the **Index Tree**), so you can step through the results one at a time. Clicking a folder result instead shows that folder in its parent's listing.

## Search Results
The top of the **Search Results** tab summarizes the search — the saved search's name (if any), the query, tags and type, how many files were found, and the sort order. The searched folder's name (with its folder icon) is shown in the top-left corner; click it to browse that folder in the Browse tab, so you can get back to where the search ran even after browsing elsewhere. The top of the tab also has one or two checkboxes and three buttons:

- **Show File Times** (checkbox, shown only when the results are sorted by **Modified** or **Best Date**): Shows the time as well as the date (`YYYY-MM-DD hh:mm AM/PM`) in the **Modified** or **Date** column. Unchecked, it shows just the date (`YYYY-MM-DD`). Other date columns, such as [property columns](#property-columns) or a [Custom sort](#custom-sort-order)'s value, aren't affected. The checkbox is remembered after you restart the app.
- **Content** (checkbox): Adds a **Content** column to the table, right after **Name**, showing the first line of text of each `.md` and `.txt` file. The checkbox is remembered, so the column stays on (or off) after you restart the app.
- **Graph**: Shows the results as a [Search-based Graph](#search-based-graph).
- **Calendar**: Opens the Calendar tab showing just the results that are calendar items (files with a valid `due` date). This replaces whatever the calendar was showing before. Unlike a calendar opened from the Browse view, it does not update itself when files change — click **Calendar** again to refresh it.
- **Refresh** (circular-arrow icon): Runs the same search again, so the list picks up files that were added, edited, renamed, or deleted since the search ran.

The results are shown as a table with these columns:

- **Path**: The folder the file (or folder) is in, relative to the searched folder. It's blank for results directly in the searched folder. Click it to browse that folder, scrolled to the result (the same as **Browse** on the index tree's right-click menu).
- **Name**: The file's (or folder's) name, with its icon. Click it, or anywhere else on the row outside the Path, to open the result: a file opens on its own, and a folder is shown in its parent folder's listing.
- **Content** (only while the **Content** checkbox is checked): The first line of text of each `.md` or `.txt` file. A Markdown file's front matter is skipped, and so are blank lines. Any characters at the start of the line that aren't letters or numbers are removed, so `# My Heading`, `> My Heading` and an indented `  My Heading` all show as **My Heading**, and a line made only of such characters (like a `---` rule) is skipped too. Lines longer than 80 characters are cut short and end with `...`. Folders, other file types and files with no text show **—**.
- **Sort value**: The value the results were sorted by. Its heading names what it holds, following the Search dialog's **Sort By** choice: **Modified** or, for **Best Date**, **Date** (the date, as `YYYY-MM-DD`, or the date and time, as `YYYY-MM-DD hh:mm AM/PM`, while **Show File Times** is checked — see below) or the **Column title** you gave a [Custom sort](#custom-sort-order) (**Custom** if you left it blank), showing the expression's value. When sorting by **File Name** this column isn't shown, since the file name is already in the Name column. A result with no value (for example a custom sort expression that gave no result) shows **—**. Whenever a value starts with a `YYYY-MM-DD`, `MM/DD/YYYY` or `MM/DD/YY` date (with or without a time or other text after it, separated by a space, or an ISO `T` for `YYYY-MM-DD`), hovering over it shows a second line saying how far that date is from today, such as **today**, **3 days ago**, or **1y 2m 5d away**. Such dates are also colored so you can tell them apart at a glance: future dates are shown in green and today's date on a blue cell, while past dates keep the table's ordinary gray. Only the calendar date counts, so a time earlier today is still shown as today. Date values in [property columns](#property-columns) are colored the same way.
- **Tag category columns**: One column for each category listed in the search's **Tag Category Columns** box, headed with the category's name, showing each result's tags in that category. See [Tag Category Columns](#tag-category-columns).
- **Property columns**: One column for each property listed in the search's **Properties** box (or every property found, for `*`), headed with the property's name, showing each result's front matter value. See [Property Columns](#property-columns).
- **Act** (actions): Hover over a row to reveal its **Delete** button.

Each column is as wide as its longest value, so paths and values are always shown in full on one line. When the table is wider than the window, scroll sideways to see the rest of it. The column headings stay at the top while you scroll. The result you last clicked is outlined in purple, so you can keep your place while stepping through the list.

A search returns **at most 500 results**. When more files match, the summary says **"Showing 500 of N files found"**, and the 500 shown are the first ones in your chosen sort order — for example, the 500 newest when sorting by modification time, newest first. Narrow the search or change the order to see others.

### Sorting by a Column
Click any column heading (except **Act**) to sort the results by that column, A–Z. Click the same heading again to reverse the order. An arrow beside the heading shows which column the list is sorted by and in which direction (up for ascending, down for descending).

Sorting only rearranges the results already shown — it doesn't run the search again, so it is instant, and with more than 500 matches it sorts the 500 shown rather than finding others. Values are compared as the text you see, ignoring upper/lower case and comparing numbers inside the text by value (so `p2` comes before `p10`). Any value that starts with a date — `YYYY-MM-DD`, `MM/DD/YYYY` or `MM/DD/YY`, with or without a time after it — is compared as a date and time instead, in any column, so dates sort in calendar order even when a column mixes the formats. Dates always sort above values that aren't dates (such as **—**), whichever direction you sort. Results with the same value keep their order from the search.

While the list is sorted by a column, an **Original Order** link appears at the top right, above the table. Click it to go back to the order the search itself produced. Running a new search, or clicking **Refresh**, also starts again in the search's own order.

## Advanced Search Predicates

**🎬 [Demo Video (with Audio): Advanced Search](https://clay-ferguson.github.io/videos/advanced-search/)**

In **Advanced Mode**, you can write JavaScript-like expressions to filter files. The following custom functions and variables are available:

*   **`$('text')`**: Returns `true` if the file content contains the text "text" (case-insensitive).
    *   Example: `$('important')` finds files containing "important".
*   **`tag('name')`**: Returns `true` if the file's front matter `tags` list contains `name` — the same tags the [Tag Picker](#tag-picker) adds. (For a simple tag search you don't need Advanced mode: use the dialog's **Tags** box — see [Using Search](#using-search).) The whole name must match, case-sensitively: `tag('todo')` matches a `todo` tag but not `todos` or `todo-later`. Write the name **without** a `#`: tags are stored in front matter without one, so `tag('#todo')` never matches anything. Hashtags typed into the body text (`#todo`) are not tags in this sense; use `$('#todo')` to find those.
    *   Example: `tag('urgent') && !tag('done')` finds files tagged urgent but not done, i.e. with front matter like:
        ```markdown
        ---
        tags:
          - urgent
        ---
        ```
*   **`past(date, lookbackDays?)`**: Returns `true` if the date is in the past. The optional `lookbackDays` parameter limits results to timestamps within the specified number of days ago (e.g., `past(ts(p.due), 7)` matches files whose `due` date is within the last 7 days).
*   **`future(date, lookaheadDays?)`**: Returns `true` if the date is in the future. The optional `lookaheadDays` parameter limits results to timestamps within the specified number of days ahead (e.g., `future(ts(p.due), 30)` matches files whose `due` date is within the next 30 days).
*   **`today(date)`**: Returns `true` if the date is today.
*   **`p`**: The file's YAML front matter properties. `p.type` is the value of the `type` property, or `undefined` if the file doesn't have one. Nested properties use normal dot syntax (`p.author.name`), and a property whose name isn't a valid identifier uses brackets (`p['due-date']`).
*   **`f`**: The file itself:
    *   `f.content`: the file's full text (for an image searched by EXIF, its EXIF text, which is what `$()` searches). Unlike `$()`, you can use any string method or regular expression on it, including case-sensitive ones.
    *   `f.size`: the size in bytes.
    *   `f.modified`: the last-modified time, as a timestamp in milliseconds, so it works directly with `past()`, `future()` and `today()` (`past(f.modified, 7)`) and compares with `ts()` (`f.modified > ts('2026-01-01')`).
    *   `f.name`: the file name, e.g. `notes.md`.
    *   `f.path`: the file's full path.
    *   `f.ext`: the lowercase extension with its dot, e.g. `.md`.

    A value that isn't available (for example, the file couldn't be read for its size) is `undefined`.
*   **`ts(dateString)`**: Converts a date/datetime string to a numeric timestamp in milliseconds (a value that is already a timestamp, such as `f.modified`, is returned unchanged, so `ts(f.modified)` works too), for use with `past()`, `future()`, and `today()` — e.g. `future(ts(p.due))`. Two formats are accepted: the app's `MM/DD/YYYY` convention (optional `HH:MM[:SS] AM/PM`) and ISO 8601 `YYYY-MM-DD` (optional 24-hour `HH:MM[:SS]`, separated by `T` or a space) — the form YAML front matter typically uses. Both are interpreted as local time; timezone suffixes are not supported. A missing property or any other format yields an invalid timestamp, for which `past()`/`future()`/`today()` all return `false`.

**Examples:**
*   Find files with "TODO" that are due in the future:
    ```javascript
    $('#TODO') && future(ts(p.due_date))
    ```
*   Find files with "Meeting" that happened in the past:
    ```javascript
    $('#meeting') && past(ts(p.due_date))
    ```
*   Find files with "TODO" due within the next 7 days:
    ```javascript
    $('#TODO') && future(ts(p.due_date), 7)
    ```
*   Find files with "Review" from the last 30 days:
    ```javascript
    $('#review') && past(ts(p.due_date), 30)
    ```
*   Find files containing both "project" and "urgent":
    ```javascript
    $('#project') && $('#urgent')
    ```
*   Find files whose front matter `category` property is `sports`:
    ```javascript
    p.category == 'sports'
    ```
    Matches files with front matter like:
    ```markdown
    ---
    category: sports
    ---
    ```
*   Find files with a nested front matter property, e.g. `author.role` set to `editor`:
    ```javascript
    p.author.role == 'editor'
    ```
    Matches files with front matter like:
    ```markdown
    ---
    author:
      name: Jane
      role: editor
    ---
    ```
*   Find files with a front matter `due_date` property that is in the future:
    ```javascript
    future(ts(p.due_date))
    ```
    Matches files with front matter like:
    ```markdown
    ---
    due_date: 06/15/2026
    ---
    ```
*   Find files whose `tags` list contains `p1`:
    ```javascript
    p.tags?.includes('p1')
    ```
    Matches files with front matter like:
    ```markdown
    ---
    tags:
      - bill
      - p1
      - to-buy
    ---
    ```
*   Combine a tag check with a content search — files tagged `urgent` that also mention "deadline":
    ```javascript
    tag('urgent') && $('deadline')
    ```
*   Find files larger than 100 KB:
    ```javascript
    f.size > 100000
    ```
*   Find files modified in the last 7 days that mention "todo":
    ```javascript
    past(f.modified, 7) && $('todo')
    ```
*   Find text files (not Markdown) whose name starts with `2026-`:
    ```javascript
    f.ext == '.txt' && f.name.startsWith('2026-')
    ```
*   Find files with a level-1 or level-2 heading named "Summary", using a regular expression on the content:
    ```javascript
    /^#{1,2} Summary/m.test(f.content)
    ```

**When a query has a mistake:**
*   **Syntax errors** (such as a missing parenthesis) are caught when you click **Search** or **Save**. The error is shown under the query box, and nothing runs or is saved until you fix it.
*   **Errors on some files** are normal and are simply treated as "no match" for that file. For example, `p.author.name` fails on files that have no `author` property.
*   **Errors on every file** usually mean a typo, such as `Tag(...)` instead of `tag(...)`. Instead of returning a misleading empty list, the search fails and shows the error.
*   **Slow queries**: if a query takes more than one second on a single file (for example, an infinite loop), the search is stopped and reports a timeout.

## Custom Sort Order
Choosing **Custom** under **Order → Sort By** in the Search dialog lets you order the results by any value you can compute from a file — most usefully a front matter property. Enter a JavaScript expression in the **Sort expression** box; it is evaluated once for each result, and the results are ordered by its value. Press **Ctrl+Enter** in the box to search.

The **Column title** box below it names the column that shows each result's sort value on the Search Results tab — for example **Due** for `ts(p.due)` — so you can tell at a glance what the results are ordered by. Leave it blank and the column is headed **Custom**.

The expression is written exactly like an [Advanced search predicate](#advanced-search-predicates) and has the same helpers: `p` (front matter properties), `f` (the file itself, e.g. `f.size` or `f.modified`), `ts()`, `$()`, `tag()`, `past()`, `future()` and `today()`. The difference is that a predicate answers *yes or no*, while a sort expression produces a *value*. Custom sorting works with any Search Mode — a Literal search for "meeting" can be sorted by due date just as well as an Advanced one.

**Example — overdue to-dos, most overdue first.** If you have a `todo` [object type](#objects-and-custom-types) with a `due` date property:

- Search Mode: Advanced
- Query: `p.type == 'todo' && past(ts(p.due))`
- Order → Sort By: Custom, Sort expression: `ts(p.due)`, Column title: `Due`
- Order → Direction: ASC

**Example — ordering by tags.** A sort expression can turn a file's tags into a value to sort on. If you mark priority with the tags `p1`, `p2` and `p3`, this labels each file with its highest priority tag:

```js
p.tags.includes('p3') ? "P3" : p.tags.includes('p2') ? "P2" : p.tags.includes('p1') ? "P1" : "n/a"
```

`p.tags` is the file's front matter `tags` list, and `includes()` checks it for one tag; the `? :` chain returns the first label whose tag is present. With Direction DESC the results list **P3** files first, then **P2**, **P1**, and **n/a** (tagged, but with none of the three), and the sort column (headed **Custom**, or the Column title you gave, such as **Priority**) shows each file's label. A file with no `tags` at all makes `p.tags.includes` fail, so it shows **—** and sorts last; write `p.tags?.includes(...)` (or use `tag('p3')` etc.) if you'd rather such files get **n/a** too.

**How values are compared:**
*   **Numbers** are compared numerically. Use `ts()` to turn a date into a number, so that dates sort by time: `ts(p.due)`. File sizes and times are already numbers: `f.size` sorts by size, `f.modified` by last-modified time.
*   **Text** is compared ignoring upper/lower case, with numbers inside the text compared by value (`item 2` comes before `item 10`).
*   **True/false** values count as 1 and 0, so `tag('urgent')` with DESC lists urgent files first.
*   Any other value — such as a front matter property holding a nested mapping or list — is shown and compared as its text (e.g. `{"level":2}`).
*   When values of different kinds are mixed, numbers come before text.
*   **No value** — a missing property (`p.due` on a file without `due`), a date `ts()` can't read, or an error on that file — always sorts **last**, in both ASC and DESC. If the expression fails on *every* file, the search reports the error instead, as with a query.

**Sorting by more than one value.** Return a list in square brackets to sort by the first value, then break ties with the next, and so on. For example, `[p.priority, ts(p.due)]` orders by `priority`, and files with the same priority by due date. Within a list, a missing value also sorts after the others at its position, whichever the direction.

**The value on each result.** With a custom sort, the sort column of the Search Results tab (headed with your **Column title**, or **Custom**) shows the value each row was sorted by, so you can see why it landed where it did. Dates produced by `ts()` or `f.modified` are shown as dates (`2026-11-20`, plus the time — e.g. `2026-11-20 02:30 PM` — when it isn't midnight), and a missing value is shown as **—**. A list shows all of its values in the one column, separated by **—**, with a missing value in the list shown as **(none)** — e.g. `3 — 2026-11-20 02:30 PM` or `(none) — 2026-11-20 02:30 PM`.

**Mistakes in the sort expression** are reported under the **Sort expression** box when you click **Search** or **Save**, just like the query. **Search** and **Save** stay disabled while Sort By is Custom and the box is empty.

## Tag Category Columns
The **Tag Category Columns** box in the Search dialog (in the **Columns** section, just below **Order**) adds columns to the [Search Results](#search-results) table that show each file's front matter tags, grouped by the [tag categories](#category-behavior) defined in the [Tags Editor](#managing-your-hashtag-library-tags-editor). List one or more category names, separated by commas, such as `priority` or `priority, status, all`. Upper/lower case is ignored. Each name adds one column, headed with the category's name, in the order you listed them. They appear after the other columns, with **Act** staying on the far right.

- **An ordinary category** (any category except `all`) holds tags that a file should have only one of, so its column shows that one tag. For example, with a `PRIORITY` category holding `none`, `p1`, `p2`, `p3` and `p4`, entering `priority` adds a **PRIORITY** column showing `p2` for a file tagged `p2`. If a file has more than one tag from the category, all of them are shown, separated by commas.
- **`all`** shows every tag on the file that is *not* in some other category, separated by commas. That includes tags that aren't defined in the Tags Editor at all.
- A file with no tag for a column shows **—**, as do folders and files other than Markdown and text files.
- **Short headings:** a `priority` column is headed **PRI.** and a `category` column **CAT.** (any upper/lower case), so these columns of short values stay as narrow as possible. Hover over the heading to see the full name.
- **Priority colors:** in a column for a category named `priority` (any upper/lower case), a `p1` cell is shown in **red** and a `p2` cell in **yellow**, so your most urgent files stand out as you scan down the list. Other priorities look like any other cell.

If you enter a name that isn't one of your tag categories, a note under the box names it, since it's probably a typo. You can still search, but that column will show **—** for every file.

The columns only add information to the results. They never change which files are found or their order (use the **Tags** box to filter by tags, or a [Custom sort](#custom-sort-order) to order by them). They work in every Search Mode, and with or without **File Contents** checked. If you change your tag categories in the Tags Editor, the columns update right away, without running the search again.

## Property Columns
The **Properties** box, in the **Columns** section of the Search dialog just below **Tag Category Columns**, adds columns to the [Search Results](#search-results) table that show values from each file's front matter. List one or more property names, separated by commas, such as `type, due`. Each name adds one column, headed with that name, in the order you listed them. They appear after any tag category columns, with **Act** staying on the far right.

- **Names match exactly**, upper/lower case included, just as they are spelled in the front matter. Spaces around the commas are ignored.
- **Nested properties:** use a dot to reach inside a property, such as `author.name` for `author:` followed by an indented `name:`.
- **Every property:** enter just `*` to get a column for every property found in any of the results, in the order they are first found. `tags` is left out, since the [Tag Category Columns](#tag-category-columns) already show tags (you can still list `tags` by name if you want it).
- **Values:** text, numbers and true/false are shown as they are. A date such as `2026-03-01` is shown as written, and hovering over a value that starts with a `YYYY-MM-DD` date shows how far away that date is. A list or a nested group of properties is shown as **obj.** for now.
- A file without the property shows **—**, as do folders and files other than Markdown and text files.

A property name may contain letters, digits, `_`, `$` and `-`, with dots between the parts of a nested name. If you enter anything else (such as a space inside a name, or `*` together with other names), a note under the box names it, and **Search** and **Save** stay disabled until you fix it.

Like tag category columns, property columns only add information. They never change which files are found or their order, and they work in every Search Mode, with or without **File Contents** checked. Click a property column's heading to [sort by it](#sorting-by-a-column).

## Search Highlight

After a search, MkBrowser highlights every occurrence of the search term across all rendered Markdown content in the Browse view — not just in the Search Results tab. This makes it easy to spot matching text as you scroll through your files.

To remove the highlight, press `Esc` twice within two seconds. This works anywhere in the app. Each press also does whatever `Esc` normally does where you are, such as closing a menu, the editor's search panel, or an editor with no unsaved changes.

## Searching the Help Tab

The Help tab has its own search bar above this guide. Type some text and click **Search** (or press **Enter**) to highlight every occurrence in the guide. The search ignores case, and it finds phrases even when part of them is bold, a link, or code. The current match is shown in orange and scrolled into view, and a counter such as `3 / 17` shows where you are.

* Click **Next** or **Prev** to move between matches. Both wrap around at the ends of the guide.
* Pressing **Enter** again without changing the text moves to the next match, and **Shift+Enter** moves to the previous one.
* Press **Escape** in the search field to clear the search and its highlights.

## Saving Search Definitions
You can save frequently used searches for quick access later. The left side of the Search dialog lists your saved searches, sorted by name.

* **Save a new search:** enter your query and set the options, then click the **＋** button above the list. Type a name in the new row and press **Enter**. The search is saved right away with the options currently shown, and it becomes the selected row. Press **Escape** to cancel. Names must be unique (ignoring upper/lower case).
* **Load a saved search:** click its row. The row is highlighted, and the top of the right side shows **Editing "name"**. When no row is highlighted, the right side shows **Unsaved search**: a one-off search that you can still run.
* **Change a saved search:** with its row selected, change the options, then click **Save** at the lower right. **Revert** discards your changes and goes back to the saved version. While there are unsaved changes, the footer says *Unsaved changes*. You are asked before those changes are thrown away by selecting a different row or closing the dialog.
* **Rename or delete:** hover over a row and click **✎** to edit its name in place, or **✕** to delete it (you'll be asked to confirm). Both take effect immediately.

A saved search keeps all of its options, including its **Tags**, **Types**, a [Custom sort](#custom-sort-order)'s sort expression and column title, its [Tag Category Columns](#tag-category-columns), and its [Property Columns](#property-columns).

Clicking **Search** only runs the search. It never saves or changes a saved definition, so you can load a saved search, adjust it for a one-off run, and search without changing what's saved.

Once saved, your search definitions appear in the **Search** menu on the application's main menu bar (sorted alphabetically). Simply click a saved search to execute it immediately.

**Tip:** You can right-click a search menu item to open the Search dialog with that definition selected. This lets you review the search parameters before running it, or edit and save the definition.

## Timeline
**Tools → Timeline** lists the 500 files under the current folder (including subfolders) with the newest dates, newest first, showing each file's **Date**. That date is the file's [best date](#best-date): a date in its name, else one in its front matter, else its modification time. It's a built-in search, so there's nothing to set up: the results open on the **Search Results** tab, labeled *Timeline*, and the refresh button there re-runs it. Turn on **Show File Times** in the results header to see the time of day as well.

Because a front matter date can be in the future (a `due` date, say), upcoming items appear at the top of the Timeline, above today's files.

Every file type is included, not just Markdown and text files. Folders are not listed. Paths matching your **Ignored Paths** setting are skipped, as in any search.

Timeline is not a saved search definition: it doesn't appear in the **Search** menu or the Search dialog's list, and it can't be saved or changed. To list files by when they were last edited instead, see [Find Recent Edits](#find-recent-edits).

### Best Date
A file's **best date** is the one date that best says when the file "happened". It is the first of these that gives a date:

1. **The file name.** A name that starts with `YYYY-MM-DD--HH-MM-SS AM/PM` (as in `2026-12-11--03-45-10-PM.md`, which is how the app names timestamped files; a space before AM/PM works too) gives that exact moment. A name that starts with just `YYYY-MM-DD` (`2026-12-11--Journal.md`, `2026-12-11 meeting.pdf`) gives noon that day.
2. **Front matter** (Markdown files only). The `due` property, or if there is none, `date`, written `MM/DD/YY` or `MM/DD/YYYY` (`YYYY-MM-DD` also works). The time of day comes from the `start` property (`HH:MM AM/PM`), with seconds zero. Without `start`, a time written in the date itself is used (`date: 12/11/26 03:45 PM`), and failing that, noon.
3. **The file's last modified time.**

A value that isn't a real date (`due: someday`, a name like `2026-02-30.md`) is skipped, and the next source is tried. Folders are dated by their name only.

## Search Tips
### Find Recent Edits
**Tools → Timeline** (see [Timeline](#timeline)) is close, but it orders files by their [best date](#best-date), which is often not when they were last edited.

To list files strictly by when they were last edited (optionally filtered by a query), create a search definition that has the settings below. For a Timeline-like search of your own, choose **Best Date** instead of File Modification Time.

- empty search text field (or your query)
- "Timeline" checkbox selected
- Order → Sort By: File Modification Time
- Order → Direction: DESC (newest first)

Which files are considered depends on the checkboxes: with **File Contents** checked, only `.md` and `.txt` files are listed (plus images when **Search Image EXIF** is checked); with only **File Names** checked, files of every type and folders are listed.

### Find Upcoming Calendar Items
To list everything due in the next 7 days, create a search definition that has:

- Search Mode: Advanced
- Query: `future(ts(p.due), 7)`

Change `future` to `past` to see what was due in the last 7 days, or use `today(ts(p.due))` for items due today. To list them in the order they come due, also set **Order → Sort By** to Custom with the sort expression `ts(p.due)` and **Direction** to ASC (see [Custom Sort Order](#custom-sort-order)). Then click **Calendar** on the Search Results tab to see them on the calendar.

### Search by Hashtag
[Run a folder analysis](#running-an-analysis) and click the hashtag under **Content Hashtags** in the [Analysis results](#clicking-a-tag). That runs a literal search for it, which is case-insensitive and also finds longer tags that start with it (clicking `#foo` also finds `#foobar`). **Ctrl+click** the hashtag to search for that exact tag instead.

You can also search for the hashtag yourself from the Search dialog, using a literal search with the hashtag as the search text.


# Replace in Files

MkBrowser includes a **Replace in Files** feature that allows you to find and replace text across all Markdown (`.md`) and text (`.txt`) files in the current folder and all subfolders.

## Using Replace in Files

1. Navigate to the folder where you want to perform the replacement.
2. Go to **Edit → Replace in Files** in the menu bar.
3. In the dialog that appears:
   - **Search for**: Enter the exact text you want to find.
   - **Replace with**: Enter the replacement text (can be empty to delete matches).
4. Click **Replace** to perform the replacement, or **Cancel** to close the dialog.

## What Happens

- The replacement searches recursively through all subfolders.
- Only `.md` and `.txt` files are processed.
- All occurrences of the search text are replaced (not just the first occurrence in each file).
- The search is **case-sensitive** and matches **exact text** only. Note that this differs from the Search feature, which ignores case — so searching for the same text there can show more matches than Replace in Files will change.
- Files configured in your **Ignored Paths** setting (see Settings) are skipped.

## Results Summary

After the replacement completes, a dialog will show you:
- The total number of replacements made.
- The number of files that were modified.
- If any files could not be processed, you'll see a count of failed files.

**Example:**
> "Replaced 15 occurrences in 4 files."

## Tips

- **Preview first**: Use the Search feature to find matches before replacing, so you know what will be changed.
- **Backup**: For large-scale replacements, consider backing up your folder first.
- **Special characters**: The search treats your text literally—special characters like `*`, `.`, or `?` are matched exactly as typed, not as wildcards or patterns.

# Folder Analysis

MkBrowser can analyze the contents of the current folder to provide useful statistics about your notes. The analysis counts two kinds of tags across your Markdown and text files, separately, so you always know how many of each you have:

- **Properties Tags** — the tags listed in a file's front matter `tags` property (the ones the [Tag Picker](#tag-picker) adds), such as `project`. These never include a `#`.
- **Content Hashtags** — hashtags written in the text of a file, such as `#project`. These always include the `#`.

## Running an Analysis

1. Navigate to the folder you want to analyze.
2. Go to **Tools → Folder Analysis** in the menu bar.
3. The analysis will immediately scan all `.md` and `.txt` files recursively (including subfolders), then display the results in the **Analysis** view.

## What Gets Scanned

- All `.md` and `.txt` files in the current folder and all subfolders are included.
- Files and folders matching your **Ignored Paths** setting (see Settings) are skipped.
- **Properties Tags** are read from the `tags` list in each file's front matter:
    ```markdown
    ---
    tags:
      - project
      - in-progress
    ---
    ```
- **Content Hashtags** are words in the text starting with `#` followed by a letter, then letters, numbers, underscores, or hyphens (e.g., `#project`, `#in-progress`, `#v2`). The `#` must be at the start of a line or after a space. Only the text after the front matter is scanned.

## Analysis Results

The Analysis view shows:

- **Total files scanned**: The number of `.md` and `.txt` files that were processed.
- **Properties Tags**: Every unique front matter tag, sorted by frequency (most common first). Each entry shows the tag and the number of **files** that list it.
- **Content Hashtags**: Every unique hashtag found in the text, sorted the same way. Each entry shows the hashtag and its total number of **occurrences** across all scanned files, so a hashtag written three times in one file counts three times.

The same word can appear in both lists. `#project` in the text and `project` in the front matter are counted separately.

## The Analysis Tab

After running an analysis, an **Analysis** tab appears in the tab bar at the top of the application (alongside Browse, Search, and Settings). You can switch between tabs freely — the analysis results are preserved until you run a new analysis or close the application.

**Note:** The Analysis tab only appears after you've run at least one analysis. It is not shown on a fresh application start.

## Clicking a Tag

In the Analysis results, every entry in both lists is a clickable button that runs a search and switches to the Search Results tab.

**Properties Tags:**

- **Click** a tag to run the advanced-mode search `tag("foo")`, which finds the files whose front matter `tags` list contains `foo`.

**Content Hashtags:**

- **Click** a hashtag to run a literal search for its text. Like any literal search, this matches the text anywhere (so `#foo` also finds `#foobar`), ignores case, and also matches file names.
- **Ctrl+Click** a hashtag to search for exactly that hashtag instead: an advanced-mode search that finds only whole, case-matching `#foo` hashtags in file text (not `#foobar`).

To combine a tag with other conditions, type a `tag(...)` expression yourself in the Search dialog's Advanced mode (see [Advanced Search Predicates](#advanced-search-predicates)).

# Folder Graph

The Folder Graph gives you an interactive, visual map of the folder you're currently browsing. Subfolders and files are drawn as nodes connected by lines that represent the parent → child relationship, laid out using a physics simulation so related items naturally cluster together.

## Launching the Graph

1. Navigate to the folder you want to visualize.
2. Open the **Tools** menu and choose one of:
    - **Graph All**: every file and subfolder.
    - **Graph Markdown**: only Markdown (`.md`) files, plus the folders that lead to them. Folders with no Markdown file anywhere beneath them are left out.
3. The application scans the folder recursively and opens a new **Graph** tab showing the result.

The graph reflects a snapshot of the folder at scan time. To refresh it (or to view a different folder), navigate to the folder you want and choose **Graph All** or **Graph Markdown** again — the existing graph is replaced.

## Reading the Graph

- **The root folder** (the one you graphed) is red.
- **Folders** are orange. Larger circles indicate folders with more direct children.
- **Files** are smaller circles: blue for Markdown files, light gray for everything else.
- The currently highlighted item (for example, the one you last clicked) is purple, with a bold label.
- **Labels** show the name of each item. Hover over a node to see its path relative to the root as a tooltip. For Markdown and text files, the tooltip shows a short preview of the file's opening lines instead.
- **Hovering** a node turns the lines from it up to the root red. Hovering a folder also turns its direct children green.

Check the pink **Links** box in the graph's header to also draw arrows from each Markdown file to the files and folders it links to (both regular links and `[[wikilinks]]`). These arrows only show connections. They don't change the layout. Hovering a node brightens its own link arrows. Links are off by default because turning them on reads every Markdown file in the graph.

## Interacting with the Graph

- **Pan**: Click and drag any empty area of the background to move the view.
- **Zoom**: Scroll the mouse wheel to zoom in and out.
- **Drag a node**: Click and drag any node to reposition it. The rest of the graph reacts physically — connected nodes follow, and the layout settles around your new position. Releasing the node lets it rejoin the simulation.
- **Click a node** (without dragging):
  - Clicking a **folder** switches to the Browse view and navigates into that folder.
  - Clicking a **file** switches to the Browse view of its parent folder and scrolls the file into view.

The graph initially auto-fits itself into the viewport once the layout settles, so you start with the entire structure in view.

## Tab Persistence

After you generate a graph, the **Folder Graph** tab stays available in the tab bar. You can switch between Browse, Search, and other tabs freely — when you return to the Folder Graph tab, your zoom level, pan position, and any nodes you dragged are exactly as you left them. The tab persists for the rest of the session, until you graph again from the **Tools** menu (which replaces the current graph), close the tab, or close the application.

## Scan Limits

To keep the graph readable and responsive, the scan is bounded:

- It descends at most 10 levels below the starting folder.
- A graph can hold at most 2,000 nodes.
- Hidden files and any paths matching your **Ignored Paths** setting are excluded, just as in Folder Analysis.

MkBrowser never shows a partial graph. If the files and folders together would exceed the node limit, it graphs the folders only and shows a yellow **"Folders Only, too many files"** badge in the graph's header (the **Links** checkbox is unavailable then, since there are no files to link). If even the folders alone exceed the limit, no graph is drawn and an error explains why. To see a smaller area in full detail, navigate into a subfolder and run the graph from there.

## Search-based Graph

The same Folder Graph view can also be populated from the results of a search, giving you a visual map of *just the files that matched* and the folders that contain them — rather than every file under a folder.

To use it:

1. Run a search from the Browse tab so that the **Search** tab is populated with results.
2. On the Search tab, click the **Graph** button at the top right of the header.
3. The Folder Graph tab opens and renders a tree containing only the matched files plus the ancestor folders needed to connect them up to a common root.

The graph behaves identically to a folder-scanned graph — pan, zoom, drag, and click-to-navigate all work the same way. The button is disabled when there are no search results to graph.

This is useful for understanding how your search hits are distributed across the directory structure: tightly clustered hits indicate a focused area, while widely scattered hits show the spread of a topic across your tree. Re-running a search and clicking **Graph** again replaces the previous graph.

# Exporting

**🎬 [Demo Video (with Audio): Generate PDF](https://clay-ferguson.github.io/videos/generate-pdf/)**

You can export the contents of the current folder into a single document.

1. Choose **Tools → Export to File**.
2. Configure the export settings:
    - **Output Folder**: Choose where to save the exported file.
    - **File Name**: Name the output file.
    - **Include Subfolders**: Check this to include content from all subfolders recursively. Folders reached through a [symbolic link](#symbolic-links) are included too, except a link back up to a folder that contains it.
    - **Include File Names**: Adds the filename as a header before each file's content.
    - **Include Dividers**: Adds a visual separator between files.
    - **Export to PDF**: If checked, the application will attempt to generate a PDF file instead of a Markdown file.
3. Click **Export** to finish.

## Export to Folder (HTML)

**Tools → Export to Folder (HTML)** creates a copy of the current folder tree that can be browsed with nothing but a web browser — handy for sharing notes with someone who doesn't use MkBrowser, or for publishing them as a static site.

1. Choose **Tools → Export to Folder (HTML)**.
2. Configure the export:
    - **Output Folder**: The full path of the folder to create. It must be **inside a folder named `exports`** (for example `~/exports/my-notes`); any other location is refused. Until you've exported somewhere, it suggests `exports/<current folder name>` in your home folder; after that it suggests the location you last used. This is a deliberate safety rule: since an export can empty its output folder, it can only ever do that somewhere you've set aside for exports. If it already exists, a red warning asks you to confirm overwriting it; confirming **permanently deletes everything in that folder** (all files and subfolders) before the export runs, so the result contains only the freshly exported files. It can't be inside the folder being exported, and MkBrowser refuses to overwrite a folder that contains the folder being exported, your home folder, or the filesystem root. The folder button picks the parent folder; the new folder's name is added for you.
    - **Index Pages**: Adds a generated `_index.html` to every folder listing its subfolders and pages (in the same order MkBrowser shows them), plus a breadcrumb trail at the top of every page. When index pages are generated, the top-level `_index.html` opens in your browser once the export finishes.
3. Click **Export**.

What ends up in the output folder:

- Every Markdown file becomes an `.html` page with the same name and relative location (`Notes/Plan.md` → `Notes/Plan.html`).
- Every other file — images, PDFs, text files, and so on — is copied as is.
- Every page carries its own styles (there is no separate stylesheet file), so a page looks right even when a viewer opens it on its own, as the Google Drive phone app does.
- Hidden files and folders (names starting with `.`) and anything matching your **Ignored Paths** setting are left out.
- A [symbolic link](#symbolic-links) is exported as a real copy of what it points at, under the link's name: a linked folder becomes an ordinary folder with all its contents, and a linked file an ordinary file. A broken link, or a folder link that points back up to a folder containing it (which would repeat forever), is left out and listed in the export's warnings.
- Inside a **Document Mode** folder (one with an `.INDEX.yaml`), every file and subfolder is renamed with an ordinal prefix that follows the document's order (`Intro.md` → `0001_Intro.html`, `Chapter 1` → `0002_Chapter 1`, …). This keeps the document order in any plain folder listing (a file manager, or Google Drive after uploading the export). Pages, index pages and breadcrumbs still show the original names, and every link is rewritten to the prefixed names. Other folders keep their names unchanged.

Pages render much as they do in MkBrowser: tables, task lists, callouts, math, `|||` columns, and the object cards of your custom types (see [Objects and Custom Types](#objects-and-custom-types)) all carry over. Links between your Markdown files are rewritten to point at the matching `.html` pages (heading links like `Plan.md#goals` included), links to folders go to that folder's index page, and images and other linked files point at their copies. Links to anything outside the exported folder are left as written.

The exported pages are fully self-contained and work offline, so code blocks — including Mermaid diagrams — appear as plain, unhighlighted text.

# Markdown Support

**🎬 [Demo Video (with Audio): Create Mermaid Diagram](https://clay-ferguson.github.io/videos/create-mermaid/)**

MkBrowser renders Markdown using **GitHub Flavored Markdown (GFM)**, which includes tables, strikethrough, task lists, and autolinks. On top of standard GFM, the following extended features are supported:

- **LaTeX math** — inline (`$...$`) and block (`$$...$$`) equations via KaTeX (see [LaTeX Math Support](#latex-math-support) below).
- **Wikilinks** — `[[filename]]` and `[[filename|alias]]` syntax for linking between files (see [Wikilinks](#wikilinks) below).
- **Map links** — `[address](<map:...>)` makes a clickable street address that opens a map search (see [Map Links](#map-links) below).
- **Syntax highlighting** — fenced code blocks with a language tag (e.g., ` ```python `) are rendered with syntax colors.
- **Mermaid diagrams** — fenced code blocks tagged ` ```mermaid ` are rendered as diagrams.
- **Objects** — a file whose front matter has a `type:` naming one of your custom types shows that object as a card above its content (see [Objects and Custom Types](#objects-and-custom-types)).
- **Escaped dollar signs** — use `\$` to display a literal `$` without triggering math mode.

## Task Lists

A task list is an ordinary list whose items start with a box: `[ ]` for an open item, `[x]` for a done one.

```md
- [ ] Buy milk
- [x] Call the plumber
- [ ] Plan the trip
    - [x] Book flights
    - [ ] Book a hotel
```

In the rendered view each item shows a checkbox in place of its bullet: an empty box, or a green box with a white tick when it is done. The boxes are display only: to tick one, edit the file. This is standard GitHub Flavored Markdown, so the list looks the same on GitHub and in other Markdown tools, and in MkBrowser's HTML exports.

While editing, press **`Ctrl+Enter`** to toggle the item on the cursor's line:

- On a task item, it flips the box between `[ ]` and `[x]`.
- On a list item without a box (`- Buy milk`), it adds one: `- [ ] Buy milk`.
- On any other line, it turns the line into a new task: `Buy milk` becomes `- [ ] Buy milk`. On an empty line you get `- [ ] ` with the cursor ready for you to type.

With several lines selected, `Ctrl+Enter` works on all of them at once. If every selected line is already a task, it ticks them all, or, if they were all ticked already, clears them all. Otherwise it gives a box to every line that lacks one, leaving existing tasks as they are. Empty lines in the selection are skipped.

## Column Layout (`|||`)

Placing `|||` on a line by itself within a Markdown file designates a column break. MkBrowser will split the document at each such delimiter and render the resulting sections side-by-side in an equal-width multi-column layout. Other Markdown renderers that are unaware of this convention will display `|||` as plain text.

The layout adapts to the available width, both in the MkBrowser window and in generated HTML (autogen output and folder exports):

- **Narrow (under 640px, e.g. a phone in portrait):** the columns stack vertically, one after another.
- **Medium (640px–1023px, e.g. a phone in landscape or a tablet):** two columns per row; any further columns wrap onto the next row.
- **Wide (1024px and up):** all columns sit side-by-side.

Columns share the width equally, except that a column holding a word too long to wrap (a long heading word or URL) widens just enough to fit it. When the columns can't all fit in a row at their needed widths, the extra columns wrap onto the next row rather than being cut off.

# Wikilinks

MkBrowser supports wikilink syntax, a popular convention (used by Obsidian, Notion, and other tools) for linking between files using double square brackets. Wikilinks are automatically converted into standard Markdown links when rendered.

## Syntax

- **Basic link**: `[[filename]]` — creates a link to the file, displayed as the filename.
- **Link with alias**: `[[filename|My Description]]` — creates a link to the file, displayed as "My Description".
- **Link to section**: `[[filename#section]]` — creates a link to a specific section heading within the file.
- **Section link with alias**: `[[filename#section|description]]` — creates a link to a section, displayed as "description".
- **Section in the same file**: `[[#section]]` — links to a heading in the file you're reading.

In a wikilink, `#` always starts a section name, and the `.md` extension is optional (`[[guide#installation]]` and `[[guide.md#installation]]` are the same link). Write the section as the heading's text, for example `[[guide#Getting Started]]`. Capitalization and punctuation don't need to match exactly. For a heading nested under another, you can write the whole path, as in `[[guide#Setup#Linux]]`, and the link goes to the last heading.

## Examples

| You write | Rendered as |
|-----------|-------------|
| `[[readme]]` | A clickable link labeled "readme" pointing to `readme` |
| `[[notes.md\|My Notes]]` | A clickable link labeled "My Notes" pointing to `notes.md` |
| `[[guide#installation]]` | A clickable link labeled "guide#installation" pointing to the "installation" section of `guide.md` |
| `[[guide#installation\|Setup]]` | A clickable link labeled "Setup" pointing to the "installation" section of `guide.md` |
| `[[#Getting Started]]` | A clickable link labeled "#Getting Started" pointing to the "Getting Started" section of the current file |

Clicking a wikilink navigates to the linked file, just like clicking any other Markdown link in MkBrowser. The `.md` extension is optional: `[[readme]]` opens `readme.md` when there is no file named just `readme`.

## Creating Files from Wikilinks

As in Obsidian, clicking a wikilink to a file that doesn't exist yet creates it for you. MkBrowser makes a new file, [headed with its name](#automatic-heading-in-new-files), and immediately opens it for editing on its own, the same single-file view you get by clicking a file in the index tree. There is no confirmation prompt.

- The new file is created in the same folder as the file containing the link.
- `.md` is added to the name unless it already ends in `.md` or a text-file extension such as `.txt`. So `[[Meeting Notes]]` creates `Meeting Notes.md`, and `[[todo.txt]]` creates `todo.txt`.
- A link to a section of a missing file, like `[[Meeting Notes#Actions]]`, creates the file (`Meeting Notes.md`) the same way.

This lets you write a link to a note you haven't written yet, then click it to start writing that note.

A file is only created when the link is a plain file name in the current folder. It must start with an ordinary file name character, and it can't contain a path. Clicking a link to a missing file whose name breaks any of these rules just opens it like any other link, and nothing is created:

- Names that start with `.`, `..`, `/` or `\`, such as `[[../other]]` or `[[.hidden]]`.
- Names that point into another folder, such as `[[subfolder/note]]`.
- Names containing a character that isn't allowed in file names on Windows (`< > : " | ? *`), or one with a special meaning in wikilinks (`#`, `^`, `[`, `]`).

# Map Links

To make a street address clickable, write it as a Markdown link whose destination is `map:`. Clicking the link opens a map search for the address in your web browser, the same way an **Address** property does on an object card (see [Property Types](#property-types)).

There are two forms:

| You type | You see | The map searches for |
|----------|---------|----------------------|
| `[123 Main St, Springfield, IL](map:)` | 123 Main St, Springfield, IL | The link text |
| `[Mom's house](<map:123 Main St, Springfield, IL>)` | Mom's house | The address after `map:` |

- With nothing after `map:`, the link text itself is the address.
- To show different text, put the address after `map:`. Wrap the whole destination in `< >` when the address contains spaces, as in the second example, because a plain Markdown link destination can't contain spaces.

Your file stores only the address, never a particular map website's URL. Map links also work in exported HTML (see [Exporting](#exporting)). Other Markdown viewers don't know the `map:` form, so they show the text but the link doesn't go anywhere.

# LaTeX Math Support

**🎬 [Demo Video (with Audio): Create LaTeX](https://clay-ferguson.github.io/videos/create-latex/)**

MkBrowser supports rendering mathematical equations using LaTeX syntax via KaTeX, compatible with GitHub's math rendering.

## Syntax

- **Inline Math**: Wrap your equation in single dollar signs: `$equation$`
  - Example: `$f(x)$` renders as an inline formula
  
- **Block Math**: Use double dollar signs on separate lines for display equations:
  ````
  $$
  equation
  $$
  ````

## Escaping Dollar Signs for Currency

Since `$` is used for math delimiters, use the standard LaTeX escape `\$` to display literal dollar signs (e.g., for monetary values):

| You type | Renders as |
|----------|------------|
| `\$100` | $100 |
| `\$49.99` | $49.99 |
| `$x^2$` | *x²* (math) |

This is the same escape convention used in traditional LaTeX and is compatible with most Markdown-with-math systems.

## Example

Here's how to write the calculus limit definition:

````markdown

# Calculus Limit Definition

For a function $f(x)$, the derivative at a point $x$ is defined as:

$$
f'(x) = \lim_{h \to 0} \frac{f(x + h) - f(x)}{h}
$$

This course costs \$99.
````

**Rendered output:**

For a function $f(x)$, the derivative at a point $x$ is defined as:

$$
f'(x) = \lim_{h \to 0} \frac{f(x + h) - f(x)}{h}
$$

This course costs $99.

# Objects and Custom Types

MkBrowser lets you turn a Markdown note into a structured record — a contact, a book, a piece of equipment, anything you like — and shows that record as a neat **card** at the top of the note. You decide what kinds of records exist and what information each one holds by defining your own **types**. Nothing is built in: you design the types that suit your notes.

An object lives in the file's **front matter** (the `---` block at the very top of the file): a `type:` line naming the type, plus the type's properties. For example, once you have defined a `person` type, a file starting like this:

**🎬 [Demo Video (with Audio): Custom Data Types](https://clay-ferguson.github.io/videos/custom-data-types-demo)**

```markdown
---
type: person
name: Clay Ferguson
birthday: 1980-05-12
cell_phone: 555-123-4567
email: clay@example.com
address: |
  1 Main St
  Dallas, TX 75001
tags:
  - friend
---
Met at the 2024 conference. Prefers email.
```

shows a card titled **Clay Ferguson**, with each of the other values on its own labeled line, above the rest of the note. The email address opens a new message, and the address opens a map.

**A file holds at most one object.** The note's body is free-form: write whatever you like around the record.

**Editing an object.** When you start editing a file whose front matter names one of your types, the editor automatically switches to **Show Properties**, so the object's properties are visible at the top of the file. This switch is remembered: properties stay shown for every file until you turn them off with the **Hide Properties** button in the editor toolbar.

**Property order.** You can type the properties in any order while editing. When you save, MkBrowser puts the front matter in a fixed order: `id` first (if the file has one), then `type` and the type's properties in the order the Types Editor lists them, then any other properties alphabetically. Only lines are moved — every value stays exactly as you wrote it — and files that don't hold an object are never reordered.

Because an object is just front matter, your files stay plain, portable Markdown: any other editor or Markdown viewer shows the YAML properties (or hides them, as most do with front matter). The object's properties sit alongside the file's other front-matter properties, such as `tags`, `id`, or calendar dates, without getting in their way.

## Defining Your Own Types (Types Editor)

Types are created and edited in the **Types Editor**.

### Opening the Types Editor

Open the **System menu** (the ☰ button at the top right of the window) and choose **Types**. A **Types** tab opens. Like the other tabs, it can be closed with its **×** button; any unsaved edits are kept if you close it and open it again later in the same session.

The Types Editor has two panes:

- **Types** (left) — every type you have defined, in alphabetical order.
- **Properties** (right) — the description and properties of the type selected on the left.

### Adding, Renaming, and Deleting Types

- **Add a type:** click the **＋** next to the **Types** heading, type the new type's name, and press `Enter`. (A type left without a name shows as *unnamed*; give it a name or delete it before saving.)
- **Select a type:** click its name to show its properties on the right.
- **Rename a type:** hover over it and click the **✎** (pencil) button.
- **Delete a type:** hover over it and click the **✕** button. If the type has properties, you are asked to confirm first.

Below the **Properties of "…"** heading on the right is the type's **Description** field. The description is optional, but it is worth filling in: it is the text shown for the type in the editor's **Insert Object** menu (see [Inserting an Object into a Document](#inserting-an-object-into-a-document)). A type with no description is listed there by its name.

### Adding and Arranging Properties

A **property** is one piece of information an object of that type holds — such as `name`, `email`, or `address`. The properties are listed in a table below the type's **Description**, one row per property, with three columns:

| Column | Purpose |
|-------|---------|
| **Name** | The key written in the YAML block, e.g. `cell_phone`. |
| **Type** | What kind of value the property holds (see [Property Types](#property-types)), picked from a drop-down. Defaults to **Text**. |
| **Description** | A short explanation, e.g. "Mobile number". It appears as a tooltip when you hover over the property on a card. |

- **Add a property:** click the **＋** next to the **Properties of "…"** heading. A new row is added at the bottom, with its name cell ready for typing.
- **Edit a name or description:** click the cell (or press `Enter` or `F2` while it has keyboard focus). Press `Enter` or click away to confirm, or `Esc` to cancel. `Tab` and `Shift+Tab` confirm and move to the next or previous cell, including the Type drop-down.
- **Change the type:** click the **Type** cell and pick from the list. The change applies as soon as you pick.
- A property name that breaks the [Naming Rules](#naming-rules) is outlined in red as soon as you confirm it. Hover over it to see why.

Hover over a property's row to reveal its buttons:

- **↑ / ↓** move the property up or down. The order matters — it is the order the properties are inserted into new objects and listed on cards.
- **✕** deletes the property.

**The first property is the card's title.** Whatever value an object has for its type's first property is shown in bold at the top of its card, so put the property that best identifies an object (such as `name` or `title`) first.

### Property Types

The **Type** of a property controls how its value is displayed and what happens when you click it. Every value is still written as plain text in your Markdown file — the property type only changes how MkBrowser presents it.

| Property Type | Shown on the card as | Clicking the value |
|---------------|----------------------|--------------------|
| **Text** | Plain text | Opens the editor, like the rest of the card |
| **Address** | A map-pin icon and a link | Opens a map search for the address in your web browser |
| **Email** | An envelope icon and a link | Opens a new message to that address in your default email app (a `mailto:` link) |
| **URL** | A link icon and a link | Opens the page in your web browser (`https://` is added if you leave it off, so `example.com` works) |
| **Phone** | A phone icon and a link | Opens a `tel:` link, which your system hands to its phone app (the punctuation is dropped, so `+1 (555) 123-4567` dials `+15551234567`; an extension like `x89` is kept). A number containing letters stays plain text |
| **Date** | A calendar icon and plain text; a recognizable date is followed by how far away it is, e.g. `05/28/2026 — 3 days ago` | Opens the editor, like the rest of the card |

### Saving Your Changes

Edits in the Types Editor are not saved until you click **Save**. While there are unsaved edits, the bottom of the editor shows **Unsaved changes**. Click **Revert** (and confirm) to discard them and go back to what was last saved.

When you save:

- Properties you added but left completely empty (no name and no description) are quietly removed.
- If something is wrong — for example two properties with the same name — nothing is saved, and the problem is described in red at the bottom of the editor. Fix it and click **Save** again.
- Your saved types take effect immediately: the **Insert Object** menu and every rendered card update without restarting.

Types are stored in MkBrowser's configuration file (`config.yaml`, under a `types:` entry), alongside your other settings.

### Naming Rules

Type names and property names:

- may contain only letters, digits, and underscores (`_`), and cannot start with a digit — e.g. `person`, `cell_phone`, `room_2`;
- must be unique — no two types with the same name, and no two properties with the same name within one type. Different types may share property names freely (e.g. two types can both have a `due` property).

**Type names ignore capitalization.** `Person`, `person`, and `PERSON` all name the same type, so you can't define two types whose names differ only in capitalization (Save reports the clash), and a file whose front matter says `type: Person` shows the card of your `person` type. Property names, on the other hand, are case-sensitive: `Email` and `email` are different properties.

The only property name you can't use is `type`, because that front-matter line says which type the object is. Any other name is allowed — including names MkBrowser also uses for its own front-matter properties. Such a property keeps that meaning too: for example, a `due` property also puts the object on the [Calendar](#calendar).

## Inserting an Object into a Document

You can type an object's properties into the front matter by hand, but the easiest way is to let MkBrowser add them for you:

1. Open a Markdown file for editing.
2. Click the **Insert Object** button — the cube icon on the editor's toolbar, just left of the **Editing actions** (☰) menu button.
3. A menu lists your types, each shown by its description (or by its name when it has none). Click the type you want.

MkBrowser adds the `type:` line followed by every property name of that type with an empty value, in the order you arranged them, at the **top of the file's front matter** (creating the front matter if the file has none). Where the cursor was doesn't matter. The front matter is shown in the editor (the same as clicking the **Show properties** button), and the cursor is placed on the first property so you can start typing. For a `person` type, a file that only had an `id` ends up looking like this:

```markdown
---
type: person
name: 
birthday: 
cell_phone: 
email: 
address: 
id: 2a7c19
---
```

Fill in the values you know and leave the rest empty — empty properties are simply not shown on the card. To give a property a value spanning several lines (an address, for instance), write `|` after the colon and put the lines underneath, indented:

```yaml
address: |
  1 Main St
  Dallas, TX 75001
```

**Properties you already have are kept.** Insert Object never changes a property that is already in the front matter, whatever its value: it only adds the ones that are missing. If the file already has `name: Clay` and you insert a `person`, `name: Clay` stays as it is and becomes part of the object.

**Inserting the same type again.** If the file already holds an object, choose **its own type** to add any of that type's properties the file doesn't have yet — handy after you add new properties to a type in the Types Editor. The missing properties are added, empty, after the existing ones; the cursor goes to the first property that has no value yet.

**When Insert Object refuses.** Nothing in the file is changed, and a message explains why, when:

- the file **already holds an object of a different type** (its front matter already has a `type:` naming another type) — a file can hold only one object;
- the front matter isn't valid YAML, or isn't written as one `key: value` per line.

The **Insert Object** button appears only when editing Markdown files. Until at least one type has been defined, its menu just says so and points you to the Types Editor.

## How Objects Are Displayed

When you view a file whose front matter's `type:` names one of your types, its object is drawn as a card at the top of the file, just below the property and tag pills and above the rest of the content:

- The **type name** appears in small capitals in the card's top-right corner.
- The value of the type's **first property** is the bold title. If it is empty, the card is titled "Untitled *type*".
- Every other property that has a value follows on its own line: an icon for its property type (if it has one), the property name, and the value — in the order defined in the Types Editor, regardless of the order in the front matter. Hover over a line to see the property's description.
- Email, address, and URL values are links (see [Property Types](#property-types)). Clicking anywhere else on the card opens the editor with the front matter shown and the cursor on the object's title property.

The object's properties (and its `type`) are left out of the property pills, since the card already shows them. The file's other front-matter properties — tags, calendar dates, anything else — still show as pills as usual. That includes a misspelled property: if you type `nmae` instead of `name`, it appears as an ordinary `nmae` pill rather than on the card, which is a good hint to fix the spelling.

Cards also appear in the [HTML folder export](#exporting), at the top of each exported page.

A YAML code block (` ```yaml `) in the body of a file is always displayed as ordinary code, even if it has a `type:` line — only the front matter can hold an object.

### When There Is No Card

A file shows no card when its front matter has no `type:`, or its `type:` doesn't match any of your types (check the spelling; capitalization doesn't matter).

If the type *does* match but a value can't be shown — a property's value is a list or a nested set of values instead of plain text — a short amber note is shown in place of the card, explaining which property is the problem (for example, **"Invalid person: address must be text"**).

### Invalid Front Matter

If a file's front matter isn't valid YAML, MkBrowser can't read any of its properties, so the file shows no tag or property pills and no card. Instead, an orange **Invalid YAML in front matter** box appears at the top of the rendered file, naming the problem and the line it was found on. Click the box to open the editor with the front matter shown and the cursor on that line. (The same box appears if the front matter is written as a list or a single value rather than `key: value` properties.)

A common cause is a value that begins with a character YAML treats specially, such as `[`, `{`, `*`, `&`, `!`, or `|`, or that contains `: ` or ` #`. For example, pasting a Markdown link as a value is invalid:

```yaml
website: [Nazo](https://example.com/gold-buying)
```

Enclose such a value in double quotes and it is read as plain text:

```yaml
website: "[Nazo](https://example.com/gold-buying)"
```

Saving a file never checks its front matter, so invalid YAML is saved as you typed it; the box is shown as soon as you view the file again.

## Changing a Type Later

You can edit your types at any time, and every document using them is displayed according to the new definition:

- **Added properties** are simply absent from existing objects until you add them.
- **Renamed or deleted properties** — existing objects still contain the old name in their front matter, which is then shown as an ordinary property pill instead of on the card. Update those files (with **Replace in Files**, for example) if you want them to match.
- **Reordering** properties changes the order lines appear on every card, and which property is used as the title.
- **Deleting a type** removes its cards: the properties show as ordinary property pills instead. Your files are never modified, so defining the type again brings the cards back.

# AI Chat

**🎬 [Demo Video (with Audio): AI Chat](https://clay-ferguson.github.io/videos/ai-chat/)**

MkBrowser includes an integrated AI chat feature that keeps each conversation in a single folder, as ordinary Markdown files. Your prompts and the AI's answers are saved as numbered files, in the order they were written:

```
HUMAN-001.md     your first prompt
AI-002.md        the AI's answer
HUMAN-003.md     your next prompt
AI-004.md        the AI's next answer
```

When using a reasoning model (such as Gemma 4), MkBrowser can also save the model's internal chain-of-thought to a file named like `THINK-003.md` right after the answer, so you can see exactly how the model arrived at it. See [Saving the Chain-of-Thought](#saving-the-chain-of-thought).

The folder is a [Document Mode](#document-mode) folder, so simply browsing it shows you the whole conversation from top to bottom. You can keep other files in the same folder too, such as images you want to ask about.

The chat buttons and menu items appear only when **Enable AI** is checked in [AI Settings](#ai-settings).

## Starting a Chat

1. Navigate to the folder you want the conversation to live in. An empty folder is best, but any folder that doesn't already contain a conversation will work.
2. Open the **Tools** menu and click **New AI Chat**. MkBrowser switches the folder to Document Mode if needed, creates `HUMAN-001.md`, and opens it in the editor.
3. Type your prompt, then click **Ask AI** in the editor's toolbar.

A dialog shows the answer as it is being written, and lets you cancel. When you close it, the answer is in the folder as the last file. If you cancel partway through, the part you received is kept, with a note at the end saying it was interrupted.

If the folder already contains a conversation, **New AI Chat** tells you so and does nothing. Use **Continue AI Chat...** instead, or start in a different folder.

### Saving the Chain-of-Thought

At the bottom left of the dialog is a **Save Chain-of-Thought** checkbox. When it is checked, the model's reasoning is saved to a `THINK` file after the answer. When it is unchecked, only the answer is saved.

You can change it at any time until you close the dialog, even after the answer has finished, so you can read the reasoning first and then decide. MkBrowser remembers your choice for the next time. It is checked by default, and has no effect with models that don't return any reasoning.

## Continuing a Chat

At the bottom of any folder that holds a conversation is a purple **Continue AI Chat...** button. Clicking it creates the next `HUMAN` file and opens it in the editor, so you can type your next prompt and click **Ask AI** again. The AI is sent all of the earlier prompts and answers in the folder, so it remembers the conversation.

If your last prompt hasn't been answered yet, the button reopens that prompt rather than creating another one.

## Viewing a Conversation

A human face is drawn beside each of your prompts, and a robot face beside each of the AI's answers, so you can tell at a glance who wrote what. `THINK` files start out collapsed. Click one's name to read it.

The order of the conversation comes from the numbers in the file names. Moving the files around with Document Mode's arrows changes how the folder looks, but not the order in which the AI is sent the conversation.

## Changing an Earlier Prompt

You can edit any prompt or answer in the conversation, and the AI will see the edited version from then on. The **Ask AI** button, however, is shown only for the last prompt, because answers are always added at the end of the conversation. To ask an earlier prompt again, delete the `HUMAN`, `AI`, and `THINK` files that come after it.

## Benefits of Folder-based Chat History

### 1. Complete Transparency
Conversations are plain files and folders. No database, no proprietary format. Inspect any conversation with `ls` and `cat`. Nothing is hidden.

### 2. Full Portability
Archive a conversation with `tar` or `zip`. Copy it to another machine. Email it. Put it on a USB drive. No export step needed — the filesystem IS the format.

### 3. Git-Native Version Control
Every conversation is diffable and recoverable with standard Git. You get full history for free. Teams can collaborate on conversations via pull requests.

### 4. Rich Artifact Responses
The AI's response isn't trapped in a text box. In [Agentic Mode](#agentic-mode) it can be an entire project structure — source code, tests, documentation, configuration files. Ask "build me a React component with tests" and get a folder you can immediately run.

### 5. Conversation Search
MkBrowser's existing search (literal, wildcard, advanced modes) works immediately across all conversations. "Find every time the AI suggested using a factory pattern" is just a content search.

### 6. Human-Readable Without MkBrowser
Even without the application, conversations are fully navigable and readable in any file manager or terminal. The design degrades gracefully to the simplest possible tools.

### 7. Obvious Ordering
The number in each file's name tells you its place in the conversation, in any tool that can list files.

### 8. Attachment-Native
Put images or text files in the same folder as the conversation, and include them in a prompt with [`#file:`](#attaching-files-with-file). No special upload UI needed.

### 9. Export
A conversation is a document, so the [export](#exporting) features turn it into a single Markdown file, a PDF, or a web page, with every turn in order.

## AI Settings

All AI-related configuration lives in **AI Settings** (System menu → **AI Settings**), plus the [AI Models](#configuring-ai-models) and [AI Personas](#configuring-personas) tabs it opens.

### Enable AI Features

Turn on **Enable AI Features** to show AI chat features in the UI.

If this is off:

- AI chat features are hidden/disabled.
- Agentic Mode, model selection, personas, usage statistics, and the **Browse Logs** button are not shown.

### AI Model

MkBrowser has **no built-in AI models**. Until you define at least one, the **AI Model** section of AI Settings says *No AI models are defined yet*, and any AI request fails with a message telling you to add one.

Once you have defined models, the **AI Model** dropdown lists them by name; the one selected is the model every AI feature uses. The first model you define is selected automatically.

Click **Configure Models** (next to the dropdown) to open the [AI Models tab](#configuring-ai-models), where models are added, changed, and deleted. That button is the only way to open the AI Models tab — there is no menu item for it.

### Configuring AI Models

The **AI Models** tab is laid out like the [Types Editor](#defining-your-own-types-types-editor): the list of your models, by name, on the left, and the details of the selected model on the right.

- **＋** (next to the **AI Models** heading) adds a model and puts its name in edit mode — type a name and press Enter.
- Hover a model to show **✎** (rename) and **✕** (delete, after a confirmation).
- The active model (the one selected on AI Settings) is marked **Active**.

Each model has these details:

- **Provider** — the kind of API the model speaks: **Anthropic**, **OpenAI / OpenAI-compatible**, or **Google**. Use *OpenAI-compatible* for local servers such as [LM Studio](#using-lm-studio) and [llama.cpp](#using-llamacpp-directly), and for any hosted service that offers an OpenAI-compatible API.
- **Model ID** — the identifier the provider expects, e.g. `claude-haiku-4-5`, `gpt-4.1-mini`, `gemini-2.5-flash`, or a local model name.
- **Base URL** — where the API lives. Leave it **blank** to use the provider's standard endpoint (shown as the field's placeholder). For a local server, enter its address, e.g. `http://localhost:8080/v1` for llama.cpp or `http://localhost:1234/v1` for LM Studio.
- **Vision** — check this if the model accepts images. Prompts containing images are refused for a model without it.
- **Input $/1M** and **Output $/1M** — the price per million input and output tokens, in US dollars. These are used for the estimated costs in [AI Usage Statistics](#ai-usage-statistics). Use `0` for a free or local model.

Changes are kept as a draft (the footer says *Unsaved changes*) until you click **Save**; **Revert** discards them. Save checks that every model has a unique name (upper/lower case is ignored), a Model ID, valid prices, and either a blank Base URL or one starting with `http://` or `https://`. If the active model was renamed, it stays active under its new name; if it was deleted, the first remaining model becomes active.

MkBrowser does **not** start, stop, or otherwise manage a local model server — it only sends requests to whatever is already listening at the model's Base URL. If nothing is listening there, AI requests fail with a connection error. No API key is needed for a local server.

### Using LM Studio

[LM Studio](https://lmstudio.ai) is a desktop app for downloading and running local models. It has a built-in OpenAI-compatible server, so there is nothing extra to install — but **chatting in the LM Studio window does not start that server**. You have to turn it on.

**1. Start the server in LM Studio**

1. Open LM Studio and go to the **Developer** tab.
2. Flip the **Status** switch at the top to on (or press `Ctrl+R` / `⌘R`). It should read **Running**.
3. Make sure a model is loaded.

When you start the server this way, LM Studio remembers it and **starts the server automatically the next time LM Studio launches**. If you turn the switch off, it stays off on the next launch too.

**2. Keep the server running without the LM Studio window (optional)**

To have the server available even when the LM Studio window is closed, open LM Studio's app settings (`Ctrl+,` / `⌘,`) and, under **Local LLM Service (headless)**, turn on **Enable Local LLM Service**. LM Studio then runs the server in the background and keeps it running in the system tray after you close the window.

You can also control the server from a terminal with LM Studio's `lms` command-line tool (installed at `~/.lmstudio/bin/lms`):

```bash
lms server start
```

```bash
lms server status
```

Note that starting the server with `lms server start` does **not** turn on the start-on-launch behavior described above; only the **Developer** tab switch does.

**3. Point MkBrowser at LM Studio**

1. In **AI Settings**, click **Configure Models** and add a model whose **Provider** is **OpenAI / OpenAI-compatible**.
2. Set its **Base URL** to `http://localhost:1234/v1` (LM Studio's default port is `1234`; if you changed it in LM Studio, use that port), then **Save**.
3. Back in **AI Settings**, select the model in the **AI Model** dropdown (the first model you define is selected automatically).

**Choosing the model**

- With a **Model ID** of `local`, LM Studio answers with whichever model is currently loaded.
- To use a specific model, set the **Model ID** to LM Studio's model identifier (for example `google/gemma-4-e2b`). You can see the identifiers in LM Studio or by opening `http://localhost:1234/v1/models` in a browser. LM Studio's just-in-time model loading (on by default) loads that model on request if it isn't loaded yet.

**Context length**

LM Studio loads models with a fairly small context window by default (often 4096–8192 tokens). Agentic Mode, `#file:` attachments, and long threads can exceed that. If replies get cut off or requests fail on long prompts, raise the **Context Length** in the model's load settings in LM Studio and reload the model.

**Thinking models**

LM Studio sends a reasoning model's "thinking" separately from the answer. MkBrowser picks this up and shows it as thinking, the same way it does for cloud models.

**Checking the connection**

If MkBrowser can't connect, check that the server is up:

```bash
curl http://localhost:1234/v1/models
```

This should print a JSON list of your models. A "connection refused" error means the server isn't running — go back to step 1.

### Using llama.cpp Directly

If you don't use LM Studio, you can run [llama.cpp](https://github.com/ggml-org/llama.cpp)'s `llama-server` yourself. Install llama.cpp (prebuilt releases are on its GitHub page, or build from source), and get a model in GGUF format.

**1. Start the server**

```bash
llama-server -m ~/models/your-model.gguf --port 8080 -c 8192 -ngl 99
```

- `-m` — path to the `.gguf` model file. Alternatively, use `-hf <user>/<repo>` to download a model from Hugging Face, for example `-hf ggml-org/gemma-3-4b-it-GGUF`.
- `--port 8080` — the port to listen on (`8080` matches MkBrowser's default).
- `-c 8192` — the context size in tokens. Raise it for Agentic Mode or long threads if your memory allows.
- `-ngl 99` — offloads model layers to the GPU. Leave it out to run on the CPU only.

The server listens only on `localhost` by default. Leave the terminal open while you use MkBrowser; stopping `llama-server` (`Ctrl+C`) stops the AI.

**2. Point MkBrowser at it**

1. In **AI Settings**, click **Configure Models** and add a model whose **Provider** is **OpenAI / OpenAI-compatible**.
2. Set its **Base URL** to `http://localhost:8080/v1`. If you used a different `--port`, change the port in the URL to match. Then **Save**.
3. Back in **AI Settings**, select the model in the **AI Model** dropdown (the first model you define is selected automatically).

`llama-server` serves exactly one model — the one you started it with — so the **Model ID** in your MkBrowser entry doesn't matter; `local` is fine.

**Thinking models**

MkBrowser shows a reasoning model's thinking whether `llama-server` sends it separately (its default) or inline as `<think>...</think>` tags (`--reasoning-format none`).

**Checking the connection**

```bash
curl http://localhost:8080/v1/models
```

This should print a JSON description of the loaded model. "Connection refused" means `llama-server` isn't running or is on a different port.


### Agentic Mode

When **Agentic Mode** is enabled, MkBrowser allows the AI to call built-in tools that interact with your file system while it is generating a response.

In this project, the agent tools include:

- Reading and listing files/folders
- Writing/creating files
- Deleting files and folders

When Agentic Mode is disabled, the AI runs in a simpler “non-agentic” mode (no tool-calling) and can only respond based on the prompt content and any attachments you included.

### Allowed Folders

**Allowed Folders** is only shown when Agentic Mode is enabled.

Enter **one absolute path per line**. The AI’s file tools are restricted to paths under these folders.

Notes:

- If the list is empty, file tools will be denied.
- Use this to scope access tightly (for example, only your notes folder or a dedicated project folder).

### API keys for cloud providers

For cloud providers, authentication is done via environment variables set before the app launches. Each model uses its **Provider**'s variable:

- **Anthropic** — `ANTHROPIC_API_KEY`
- **OpenAI / OpenAI-compatible** — `OPENAI_API_KEY`
- **Google** — `GOOGLE_API_KEY`

An OpenAI-compatible model with a **Base URL** set doesn't need `OPENAI_API_KEY` (local servers ignore the key); if the variable is set, it is sent to that URL.

MkBrowser does not provide UI fields for entering API keys, and never stores them in its config file.

### AI Usage Statistics

After you make at least one AI request, an **AI Usage Statistics** section appears in Settings.

It shows:

- **Total Requests**
- **Total Tokens** (input + output)
- **Estimated Total Cost**
- A per-model breakdown of requests, tokens, and estimated cost

In [Agentic Mode](#agentic-mode), answering one question can take several calls to the model. That counts as one request, and its tokens and cost include every call.

Each request's cost is computed when it is made, from the **Input $/1M** and **Output $/1M** prices of the model that served it (see [Configuring AI Models](#configuring-ai-models)). Changing a model's prices later doesn't change past costs, and usage stays listed under the name the model had at the time.

Use **Reset** to clear the saved usage stats. This cannot be undone.

### AI Logs

MkBrowser saves every prompt it sends to a model, and every response, as Markdown files in a log folder on your computer (`~/.config/mk-browser/logs/ai` on Linux). Click **Browse Logs** at the bottom of AI Settings to open that folder in your system's file manager.

Log files are never deleted automatically, so you may want to clear out old ones from time to time.


## Attaching files with `#file:`

**🎬 [Demo Video (with Audio): AI Vision](https://clay-ferguson.github.io/videos/ai-vision/)**

MkBrowser supports a lightweight “attachment directive” you can put directly into your prompt.

If a line in your prompt (a `HUMAN-XXX.md` file) matches this format:

```markdown
#file:<pattern>
```

MkBrowser will try to match files in the **current conversation folder** (the same folder that contains the prompt you’re editing), read the matched files, and embed their contents into the prompt that is sent to the model.

### Patterns and wildcards

- Patterns are matched against **filenames in the current folder** (non-recursive).
- `*` is supported as a wildcard (matches any sequence of characters).
- Patterns are **relative to the current folder**. In practice, this means you should use filenames like `notes.md` or patterns like `*.md` — not paths into subfolders.

Examples:

```markdown
#file:notes.md
#file:*.md
#file:diagram-*.mmd
```

You can include multiple `#file:` lines; matches are deduplicated.

### What gets sent to the AI

- The `#file:` lines themselves are removed from the prompt text.
- Matched **text files** are appended to the prompt in an `<attached_files>` block (each file is wrapped in a `<file ...>` tag).
- Matched **image files** (like `.png`, `.jpg`, `.gif`, etc.) are attached as images (for models that support vision).

Notes:

- The conversation's own files (`HUMAN-001.md`, `AI-002.md`, `THINK-003.md`, and so on) are never attached, even if a pattern matches them. The AI is already sent the conversation.
- Images are sent only with the prompt you are asking, not again with each later prompt. To ask about an image again later, repeat the `#file:` line.
- If a pattern matches zero files, it’s silently ignored.

## AI Rewrite

**🎬 [Demo Video (with Audio): AI Co-Authoring/Writing](https://clay-ferguson.github.io/videos/ai-rewrite-demo/)**

MkBrowser includes an AI-powered **Rewrite** feature that can improve the content you're currently editing. When you have a Markdown or text file open in the editor, a **Rewrite** button appears in the toolbar alongside the Save and Cancel buttons.

### Enabling AI Rewrite

The Rewrite feature is disabled by default. To turn it on:

1. Open **AI Settings** (System menu → **AI Settings**).
2. Check the **Enable AI Rewrite** checkbox in the top section, next to **Enable AI**.

Once enabled, the **Rewrite** button appears in the editor toolbar whenever you open a file for editing.

### How to use Rewrite

1. Open a file for editing by clicking the **Edit** button (pencil icon).
2. Write or modify your content in the editor.
3. Click the **Rewrite** button. 
4. When the AI finishes, a **diff review editor** appears showing your original text alongside the AI's suggested changes, with additions and deletions highlighted.
5. Review the changes, then:
   - Click **Accept All** to replace your editor content with the rewritten version.
   - Click **Cancel Rewrite** to discard the suggestions and keep your original text.
6. After accepting, you can continue editing or click **Save** to write the file to disk.

### AI Interjections

Sometimes you don't just want the AI to polish what you wrote — you want to *tell it something* about the rewrite it's about to do: expand this part, add examples here, keep this paragraph short. You can do that inline, right where it matters, by placing an **`<ai>` interjection** in your content.

An interjection is a block wrapped in `<ai>` and `</ai>` tags. Everything inside it is read as **instructions to the AI**, not as text to be rewritten:

```markdown
There are numerous birds in the Tennessee Valley area.

<ai>
Mention several bird species, and say which ones are year-round residents.
</ai>

They are a big part of what makes the region feel alive.
```

When you click **Rewrite**, the AI follows the instruction — in the example above, it expands the prose with actual bird species — and returns the improved text with **the `<ai>` block left exactly as you wrote it**, in the same spot.

That last part is deliberate: your interjections are meant to *live in the document*. Because the AI copies them through untouched instead of consuming them, you can look at the result, adjust the wording of an interjection, and run **Rewrite** again — as many rounds as you like. Think of them as standing directions to your co-author rather than one-time commands, and they stay available for the next pass.

When you're finished with an interjection, delete it yourself. Nothing in MkBrowser removes it for you, so an `<ai>` block will remain in the saved file until you take it out.

#### Tips

- **Use it anywhere, as often as you like.** Interjections are positional: put each one next to the passage it applies to, and use several in one file if you have several instructions.
- **Write the instruction plainly.** "Add a concrete example here", "cut this section in half", "explain this for a non-technical reader" — anything you'd say to a human co-author works.
- **Iterate.** If a result isn't what you wanted, you don't have to retype anything: the interjection is still sitting there in the text. Sharpen the wording and rewrite again.
- **Review the diff.** The diff review editor shows exactly what the AI did with your instruction. Your `<ai>` blocks should appear unchanged in the diff — if one comes back reworded or missing, click **Cancel Rewrite** and try again.
- **Works with both kinds of rewrite.** Interjections are understood on a full-file **Rewrite** and on an **AI Rewrite Selection** alike. On a selection rewrite, put the `<ai>` block *inside the text you select* — everything outside the selection is treated as read-only context that the AI is told to ignore, so an interjection left outside it has no effect.

### Rewriting a Selection

Instead of rewriting the entire file, you can select a specific portion of text and rewrite just that region:

1. Open a file for editing.
2. Use your mouse or keyboard to **select a range of text** in the editor.
3. The button label changes from **AI Rewrite** to **AI Rewrite Selection**, indicating the feature is active.
4. Click **AI Rewrite**. The AI receives the full file for context but rewrites only the selected portion.
5. The diff review editor shows the result as a full-file diff, with changes localized to the region you selected.
6. Accept or cancel as usual.

This is especially useful for long documents where you want to improve a single paragraph or section without affecting the rest of the file.

[AI interjections](#ai-interjections-the-ai-tag) work here too — just be sure the `<ai>` block falls inside the text you select.

### Full Document Context

When you are working in **Document Mode** (a folder that has custom file ordering enabled), you can give the AI awareness of the entire document — not just the file you are editing — by enabling **Full Document Context**.

#### What it does

Normally, when you rewrite a file, the AI only sees the content of that single file. With Full Document Context enabled, the AI also receives the content of all other Markdown and text files in the same folder, arranged in document order (as defined by the folder's ordering). The file you are editing sits at the center; files that come before it in the document appear above your content, and files that come after appear below. This gives the AI the full picture of where your content sits within the larger document, so it can produce rewrites that are consistent in tone, terminology, and narrative flow with the surrounding material.

The same context is applied whether you are rewriting an entire file or just a selected region.

#### Requirements

- The folder you are browsing must be in **Document Mode** (i.e. it must have custom file ordering enabled). If it is not, the setting has no effect and the AI only sees the file being edited — the same behavior as when the option is off.
- The feature applies to files in the **current folder only**. Files inside subfolders are not included.

#### Enabling Full Document Context

1. Open **AI Settings** (System menu → **AI Settings**).
2. In the top section, check **Rewrite using Full Doc Context (Document-Type Folders Only)**. (The option appears only while **Enable AI Rewrite** is checked.)

The setting is saved automatically. It remains active across sessions until you uncheck it.

**Note:** Loading every file in a large document into the AI prompt can use significantly more tokens and may increase cost and response time. Consider enabling this option selectively for documents where cross-file consistency matters most.

### Expand Editor

When editing a file, click the **Editing actions** menu button (the ☰ button just left of **Cancel** / **Save**) and choose **Expanded Editor**. The code editor then fills the entire browse area — all other file entries are hidden — giving you a distraction-free full-width editing surface. A check mark beside **Expanded Editor** shows it is on; choose it again to return to the normal view with other entries visible. The setting is remembered between sessions.

This is especially useful when working on long files or when you need to see as much of the document as possible while editing.

AI Chat prompts (`HUMAN-XXX.md` files) ignore this setting. They are always edited in place in the folder listing, so you can see the rest of the conversation while you write.

## AI Personas

**🎬 [Demo Video (with Audio): AI Personas (User-Customized AI Agent)](https://clay-ferguson.github.io/videos/chat-persona-demo/)**

You can create multiple named **AI Personas**. Personas are how you describe to the AI what role you want it to play in chat conversations (or when using the "AI Rewrite" feature). The active persona's instructions are added to the AI's system prompt.

An example of a "Persona" would be something you could name "Hemmingway" which would contain this text: "You write very elaborately in the style of Ernest Hemmingway, adding your own flair and significantly lengthening the text, by adding your own creative (even if fictitious) ideas."

The built-in **[Default Agent]** persona is always available in the persona dropdowns and means "no custom persona". It can be selected, but not edited or deleted, and it isn't listed on the AI Personas tab.

### Configuring Personas

Personas are defined on the **AI Personas** tab. To open it, go to **AI Settings** (System menu → **AI Settings**) and click **Configure Personas** next to the persona dropdown — that button is the only way to open the tab.

The tab is laid out like the [AI Models tab](#configuring-ai-models): your personas, by name, on the left, and the selected persona's **Persona Instructions** on the right.

- **＋** (next to the **AI Personas** heading) adds a persona and puts its name in edit mode — type a name (e.g. `Academic`, `Casual`, `Concise`) and press Enter. Then type its instructions in the **Persona Instructions** box.
- Click a persona to see and edit its instructions. The **Persona Instructions** box is the same editor used for Markdown files, so instructions can include Markdown and get the same syntax highlighting, spell checking, and right-click menu.
- Hover a persona to show **✎** (rename) and **✕** (delete, after a confirmation).
- The active persona is marked **Active**.

Changes are kept as a draft (the footer says *Unsaved changes*) until you click **Save**; **Revert** discards them. Persona names must be unique (upper/lower case is ignored), and `[Default Agent]` is reserved. If you rename the active persona it stays active under its new name; if you delete it, the active persona goes back to **[Default Agent]**.

### Selecting the Active Persona

Pick the active persona from the persona dropdown in **AI Settings**. The active persona is used by AI Chat and by the **Rewrite** button.

**Tip:** Create a persona for each writing context you work in — for example, a formal academic tone, plain language for a general audience, or a structured bullet-point format. Switch between them from the dropdown without leaving your document.

# Settings

The Settings view (accessible from the **System menu** → **Settings**, or the Settings tab) controls the application's visual layout and general behaviour.

## Appearance

| Setting | Options | Description |
|---------|---------|-------------|
| **Font Size** | Small / Medium / Large / Extra Large | Controls the text size used throughout the application. |
| **Content Width** | Narrow / Medium / Wide / Full Width | Sets the maximum width of the content area in the Browse view. Narrower widths improve readability on wide monitors. |
| **Folder Tree** | Hidden / Narrow / Medium / Wide | Controls the width of the Index Tree panel on the left. Choose **Hidden** to remove the panel entirely and give the browse area maximum space. |
| **Slideshow Timeout (seconds)** | number (default 5, minimum 0.5) | How long each image is shown before the fullscreen image viewer's slideshow moves to the next one — see [Slideshow](#slideshow). An invalid entry is discarded and the field reverts to the saved value. |
| **Folders on Top** | checkbox | When checked, folders are always sorted above files regardless of the current sort order. |
| **Show Table of Contents** | checkbox | When checked, a rendered table of contents is shown inline inside any Markdown file that contains a `<!-- TOC -->` block. |

Changes to all appearance settings take effect immediately and are saved automatically.

## Files to Ignore

Enter folder or file names (one per line) that should be excluded from search results, Replace in Files, Folder Analysis, Folder Graph scans, the Calendar scan, link auto-repair, and Export to Folder (HTML). For example:

```
node_modules
.git
dist
```

Entries are matched by name anywhere in the tree — you do not need to specify full paths.

## Calendar Folder

Enter the absolute path to the folder where new calendar item files are created when you click or drag across an empty slot in the Calendar view (see [Creating Calendar Entries](#creating-calendar-entries)). This setting is required for that: while it is empty, clicking a slot shows a message asking you to set it, and no file is created.

## Journal Folder

Enter the absolute path to the folder that holds your daily journal files. The **Journal** button in the tab bar opens (and creates, when needed) today's journal file in this folder — see [Journal](#journal). The folder must already exist; while this setting is empty or points at a missing folder, the Journal button shows a message instead.

# Image Viewer and EXIF Metadata

Clicking any image file in the Browse view expands it and shows an inline preview. An **EXIF** button appears on the image card (both in the expanded view and in the collapsed row). Clicking it opens the EXIF dialog, which displays all embedded metadata read from the image file, grouped by category:

- **Exif** — camera settings, exposure, focal length, etc.
- **GPS** — location coordinates if recorded by the device.
- **IPTC / XMP** — editorial and descriptive metadata.
- **File Details** — basic file properties.
- Additional groups (ICC Color Profile, JFIF, PNG, WebP, GIF, Photoshop) appear when present.

## Slideshow

While viewing an image file fullscreen, press **S** to start a slideshow: every *Slideshow Timeout* seconds (set in [Settings → Appearance](#appearance)) the viewer moves to the next image in the current folder, and after the last image it wraps around to the first and keeps going. **[Slideshow]** is shown in the keyboard-hint line at the top left while it runs. Press **S** again to stop it.

You can still use the **Left**/**Right** arrow keys during a slideshow; the timer restarts on the image you navigate to. The slideshow pauses while a dialog (such as the delete confirmation or the EXIF dialog) is open.

## Editing EXIF Data

The EXIF dialog is not read-only. Click the **Edit** button in the dialog to switch into edit mode, where every metadata value becomes an editable text field. After making changes, click **Save** to write the updated metadata back to the image file on disk. Click **Cancel** to discard changes.

## ExifTool Requirement

Saving EXIF edits requires the [ExifTool](https://exiftool.org/) command-line utility to be installed on your machine — MkBrowser runs the `exiftool` command to write metadata to image files. (Simply *viewing* metadata in the EXIF dialog does not require it.) On Debian/Ubuntu Linux, install it with:

```bash
sudo apt install libimage-exiftool-perl
```

If ExifTool is not installed, the rest of MkBrowser works normally; only saving EXIF changes (and image-size detection for a few uncommon formats) will fail.

# Automatic Markdown-to-HTML Export (Front Matter Autogen)

MkBrowser supports a powerful feature that lets you automatically generate and maintain an HTML version of any Markdown file, simply by adding a special YAML front matter block at the top of your file. This is especially useful if you want to use your Markdown notes as a browser landing page, or quickly access a set of links and notes in your web browser without opening MkBrowser.

## How It Works

1. **Add a front matter block** to your Markdown file, like this:

   ```markdown
   ---
   autogen:
     outputFile: /path/to/output.html
   ---
   # My Links
   - [Google](https://google.com)
   - [GitHub](https://github.com)
   ```

2. **Edit and save** the Markdown file in MkBrowser as usual.

3. **MkBrowser will automatically generate an HTML file** at the location you specify in `outputFile`. The HTML is fully self-contained (no external CSS or JS), styled for readability, and supports all the Markdown features of MkBrowser—including math, tables, and custom column layouts (using `|||` as a column break).

4. **Open the generated HTML file in any web browser**. You don't need MkBrowser to view or use the HTML version.

## Use Case: Browser Landing Page

A great use for this feature is to keep your favorite links and notes in a Markdown file, but use the generated HTML as your browser's home page or a quick-access dashboard. This way, you can edit your links in Markdown (with all the power of MkBrowser's editor and search), but instantly access them in your browser—no need to open MkBrowser just to click a link.

- **Edit in Markdown**: Use MkBrowser for fast editing, search, and organization.
- **Browse in HTML**: Set the generated HTML file as your browser's start page, or bookmark it for one-click access.

## Technical Details
- The HTML output is updated every time you save the Markdown file in MkBrowser.
- The output file path can be absolute or relative (relative paths are resolved against the Markdown file's location).
- The HTML includes all styling and assets inline—no external dependencies.
- The special `|||` syntax splits your content into columns in the HTML output. The columns are responsive: on a phone they stack vertically, so the page stays readable on a narrow screen (see [Column Layout](#column-layout-)).
- You can use this for any purpose: dashboards, link pages, project overviews, or even as a personal wiki.

**Tip:** You can maintain multiple Markdown files with different `autogen.outputFile` targets, each generating a different HTML dashboard or landing page.

# Calendar

**🎬 [Demo Video (with Audio): Calendar Features](https://clay-ferguson.github.io/videos/calendar-demo/)**

MkBrowser includes a built-in calendar view that displays scheduled items derived directly from the Markdown files in your currently browsed folder.

## Opening the Calendar

To open the calendar, click **Show Calendar** icon (at top of Browse View). MkBrowser will scan the folder you are currently browsing in the Browse View and populate the calendar with any files that contain calendar entries in their Front Matter YAML. The calendar always opens on today's date. The calendar remains open as its own tab and can be switched to at any time.

**Note:** The calendar is populated when you click **Show Calendar**. If you want to refresh the calendar data (for example, after adding new files), simply click **Show Calendar** again. The calendar also watches for file changes automatically — if you edit a file that has a calendar entry, the calendar updates in real time without requiring a manual refresh.

## Creating Calendar Entries

Calendar entries are defined using [Front Matter YAML](https://jekyllrb.com/docs/front-matter/) at the top of any Markdown file. To make a file appear on the calendar, add a `due` property to the front matter:

```yaml
---
due: 05/28/2026
---
```

You can also create an entry from the calendar itself: click an empty day, or drag across a range of time in the Week or Day view. MkBrowser asks for a file name, creates the file in your [Calendar Folder](#calendar-folder) with `due` (plus `start` and `duration` for a timed range) already filled in, and opens it for editing.

The `due` date is normally written as `MM/DD/YYYY`. Two other formats are also accepted: `M/D/YY`, where a two-digit year is read as 20YY (so `5/28/26` is May 28, 2026), and `YYYY-MM-DD` (e.g. `2026-05-28`), which many other tools write. Leading zeros are optional in all of them. A `due` value that isn't a real date in one of these formats (such as `13/45/2026` or `May 28`) is ignored, and the file won't appear on the calendar. The file's name (without the folder path) is used as the label for the calendar entry.

### Adding a Start Time and Duration

You can optionally specify a start time and duration to place the entry at a specific time of day rather than as an all-day event:

```yaml
---
due: 05/28/2026
start: 2:00 PM
duration: 1.5
---
```

- **`start`** — The time of day the event begins, in 12-hour format (e.g. `9:00 AM`, `2:30 PM`).
- **`duration`** — How long the event lasts, in hours. Decimal values are supported (e.g. `1.5` = 90 minutes).

If `start` and `duration` are omitted, the entry appears as an all-day event on the specified `due` date.

Instead of typing these properties by hand, you can set them in the **Calendar Info** dialog. While you are editing a Markdown file, click the hamburger (**Editing actions**) button just left of **Cancel** and **Save**, then choose **Calendar Info**. The dialog's changes go into the editor, and they are written to the file when you click **Save**.

## Navigating the Calendar

The calendar toolbar provides standard navigation controls:

- **Today** — Jump to the current date.
- **Back / Next** — Move backward or forward by the currently selected time unit (month, week, or day).
- **Month / Week / Day / Agenda** — Switch between calendar view modes.

Your current view mode and the date you are viewing are both remembered automatically. If you switch to the Browse View and return to the Calendar tab, the calendar will restore exactly where you left off. Clicking **Show Calendar** again, however, always brings the calendar back to today.

## Jumping to a File

Click any event on the calendar to jump directly to that file in the Browse View. MkBrowser will switch to the Browse tab and show that file by itself (the same single-file view you get when clicking a file in Search Results), making it easy to read and edit the corresponding Markdown file.

## Jumping to a Date from a File

The property pills shown above a Markdown file in the Browse View are split into two halves — the property name on the left and its value on the right — and for a `due` property the two halves do different things:

- **Click the name (`due`)** to open the date picker dialog and *change* the date.
- **Click the value (the date itself)** to *go look at* that date: MkBrowser opens the Calendar tab scrolled to that date, scanning the file's own folder for calendar items. The file you clicked also becomes the highlighted file, so its purple border reminds you where you left off when you return to the Browse View.

Every other property pill behaves the same no matter which half you click.

## What Gets Scanned

The calendar scans all Markdown files (`.md`) inside the folder you were browsing when you opened the calendar. Files without a `due` property in their front matter are silently ignored. Subfolders are included in the scan. Only files inside the original scanned folder are tracked — browsing to a different folder in the Browse View does not affect the calendar until you click **Show Calendar** again.

## Recurring Events

Add an `rrule:` block to make an entry repeat. The property names mirror the iCal RFC 5545 `RRULE` field names:

```yaml
---
due: 05/20/2026        # first occurrence / recurrence start
start: 10:00 AM        # optional — applies to every occurrence
duration: 1            # optional hours
rrule:
  freq: weekly         # daily | weekly | monthly | yearly
  interval: 2          # every N freq-units (default: 1)
  byday: MO,WE,FR      # iCal day codes — MO TU WE TH FR SA SU (weekly only)
  until: 12/31/2026    # recurrence end date (exclusive with count)
  count: 10            # max number of occurrences (exclusive with until)
---
My Calendar event.
```

# Journal

MkBrowser makes it easy to keep a running journal of your day: click the **Journal** button (the clock icon at the right end of the tab bar, left of the System menu), type a note, and save.

Clicking **Journal**, from any tab:

1. Switches to the Browse view, showing your [Journal Folder](#journal-folder). If that folder is outside the folder you are currently browsing, it becomes the new root folder (just like opening a [Recent Folder](#recent-folders) outside the current root).
2. Opens today's journal file, named `YYYY-MM-DD--Journal.md` (for example `2026-12-10--Journal.md`), in the Markdown editor. If the file doesn't exist yet it is created (empty).
3. Adds a new line with the current time, such as `03:07 PM: `, at the end of the file, and places the cursor right after it, so you can start typing immediately. If the file already has an entry, a blank line is added above the new time line to separate the two.

The time line is not saved until you save the file (**Ctrl+S** or the **Save** button). Because the editor already contains a change (the new time line), **Escape** does not close it; click **Cancel** (or press **Ctrl+Q**) to close it without saving.

If today's journal is already open in the editor when you click **Journal**, nothing is added: MkBrowser just takes you to it and puts the cursor at the end, leaving any unsaved text as it is.

A day's journal file builds up like this:

```markdown
09:15 AM: Started on the quarterly report.

01:40 PM: Met with the design team about the new layout.
```
