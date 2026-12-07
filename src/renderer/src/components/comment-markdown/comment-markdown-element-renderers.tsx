import React from 'react'
import { isTrustedCompactImageSrc } from './comment-markdown-sanitize'
import type { Element } from 'hast'
import type { Components } from 'react-markdown'
import { NATIVE_CHAT_FILE_HREF_PREFIX } from '../../../../shared/native-chat/file-access/native-chat-href-routing'
import {
  CommentMarkdownDocumentCode,
  CommentMarkdownDocumentPre
} from './comment-markdown-code-renderers'
import {
  GitHubUserAttachmentVideo,
  InsideMarkdownAnchorContext,
  isGitHubUserAttachmentVideoLink
} from './comment-markdown-github-attachment-media'
import { DocumentMarkdownImage } from './comment-markdown-document-image'
import { ExpandableMarkdownImage } from './MarkdownImageLightbox'
import { MarkdownGitHubCallout } from '@/components/comment-markdown/markdown-github-callout'
import { readGitHubCalloutKind } from '../../../../shared/github/markdown/github-callouts'
import {
  MARKDOWN_TABLE_CELL_COMPONENTS,
  MarkdownList,
  MarkdownListItem,
  markdownNodeDirection
} from './markdown-text-direction'

function compactHeading(level: 1 | 2 | 3 | 4 | 5 | 6, className: string): Components['h1'] {
  return ({ node, children }) => (
    <span dir={markdownNodeDirection(node)} className={className} role="heading" aria-level={level}>
      {children}
    </span>
  )
}

function documentHeading(
  Tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6',
  className: string
): Components['h1'] {
  return ({ node, children }) => (
    <Tag dir={markdownNodeDirection(node)} className={className}>
      {children}
    </Tag>
  )
}

const COMPACT_HEADING_COMPONENTS: Pick<Components, 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'> = {
  h1: compactHeading(1, 'comment-md-h comment-md-h1 font-bold'),
  h2: compactHeading(2, 'comment-md-h comment-md-h2 font-bold'),
  h3: compactHeading(3, 'comment-md-h comment-md-h3 font-semibold'),
  h4: compactHeading(4, 'comment-md-h font-semibold'),
  h5: compactHeading(5, 'comment-md-h font-semibold'),
  h6: compactHeading(6, 'comment-md-h font-semibold')
}

const DOCUMENT_HEADING_COMPONENTS: Pick<Components, 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'> = {
  h1: documentHeading(
    'h1',
    'mb-3 mt-5 border-b border-border/60 pb-2 text-[20px] font-semibold tracking-tight leading-tight first:mt-0'
  ),
  h2: documentHeading(
    'h2',
    'mb-2 mt-5 border-t border-border/45 pt-3.5 text-[17px] font-semibold tracking-tight leading-snug first:mt-0 first:border-t-0 first:pt-0'
  ),
  h3: documentHeading(
    'h3',
    "mb-2 mt-4 flex items-center gap-2 text-[15px] font-semibold tracking-tight leading-snug first:mt-0 before:inline-block before:h-[0.95em] before:w-[3.5px] before:shrink-0 before:rounded-full before:bg-theme-accent/85 before:content-['']"
  ),
  h4: documentHeading('h4', 'mb-1.5 mt-3.5 text-[14px] font-semibold tracking-tight first:mt-0'),
  h5: documentHeading('h5', 'mb-1 mt-3 font-semibold first:mt-0'),
  h6: documentHeading('h6', 'mb-1 mt-3 font-semibold first:mt-0')
}

export type CommentMarkdownLinkClickHandler = (
  event: React.MouseEvent<HTMLElement>,
  href: string | undefined
) => void

/** Rendered as a component, so it may hold state. */
export type DocumentCodeBlockRenderer = (props: {
  children?: React.ReactNode
  language?: string
  /** Whole-document fence line stays stable while streaming only escapes within lines or appends text. */
  sourceLine?: number
  fenceClosed?: boolean
}) => React.JSX.Element

function handleMarkdownAnchorClick(
  event: React.MouseEvent<HTMLAnchorElement>,
  href: string | undefined,
  onLinkClick: CommentMarkdownLinkClickHandler | undefined
): void {
  // Link clicks must not activate outer cards; images consume clicks only with a wired handler.
  event.stopPropagation()
  const trimmedHref = href?.trim()
  if (
    trimmedHref?.toLowerCase().startsWith('file:') ||
    trimmedHref?.startsWith(NATIVE_CHAT_FILE_HREF_PREFIX)
  ) {
    event.preventDefault()
  }
  onLinkClick?.(event, href)
}

function handleMarkdownAnchorAuxClick(
  event: React.MouseEvent<HTMLAnchorElement>,
  href: string | undefined,
  onLinkClick: CommentMarkdownLinkClickHandler | undefined
): void {
  if (event.button === 1) {
    handleMarkdownAnchorClick(event, href, onLinkClick)
  }
}

export function createCompactCommentMarkdownComponents(
  onLinkClick?: CommentMarkdownLinkClickHandler,
  expandImages = false
): Components {
  return {
    // Avoid paragraph margins in dense cards.
    p: ({ node, children }) => (
      <span dir={markdownNodeDirection(node)} className="comment-md-p">
        {children}
      </span>
    ),
    a: ({ node, href, children }) => (
      <a
        dir={markdownNodeDirection(node)}
        href={href || undefined}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-2 text-foreground/80 hover:text-foreground"
        onClick={(e) => handleMarkdownAnchorClick(e, href, onLinkClick)}
        onAuxClick={(e) => handleMarkdownAnchorAuxClick(e, href, onLinkClick)}
      >
        {children}
      </a>
    ),
    // Bare fences have no language class; style all code inline, then use higher-specificity pre/code overrides for blocks.
    // Keep compact diagrams as bounded source so async SVG cannot reshape sidebar lists.
    code: ({ children }) => (
      <code
        dir="ltr"
        className="rounded bg-accent px-1 py-px text-[10px] font-mono [overflow-wrap:anywhere]"
      >
        {children}
      </code>
    ),
    pre: ({ children }) => (
      <pre
        dir="ltr"
        className="my-1 max-h-32 max-w-full overflow-x-auto rounded bg-accent p-1.5 text-[10px] font-mono"
      >
        {children}
      </pre>
    ),
    ul: ({ node, children }) => (
      <MarkdownList tag="ul" node={node} className="my-0.5 ms-3 list-disc space-y-0">
        {children}
      </MarkdownList>
    ),
    ol: ({ node, children, start }) => (
      <MarkdownList
        tag="ol"
        node={node}
        start={start}
        className="my-0.5 ms-3 list-decimal space-y-0"
      >
        {children}
      </MarkdownList>
    ),
    // Task checkboxes are read-only; pointer input would otherwise activate card editing.
    li: ({ node, children }) => (
      <MarkdownListItem node={node} className="leading-normal [&>input]:pointer-events-none">
        {children}
      </MarkdownListItem>
    ),
    // Preserve compact span flow while heading roles retain navigable hierarchy.
    ...COMPACT_HEADING_COMPONENTS,
    hr: () => <hr className="my-1 border-border/50" />,
    blockquote: ({ node, children }) => {
      const calloutKind = readGitHubCalloutKind(node?.properties.dataCallout)
      const dir = markdownNodeDirection(node)
      return calloutKind ? (
        <MarkdownGitHubCallout dir={dir} kind={calloutKind} className="my-0.5 border-s-2 ps-2">
          {children}
        </MarkdownGitHubCallout>
      ) : (
        <blockquote
          dir={dir}
          className="my-0.5 border-s-2 border-border/60 ps-2 text-muted-foreground/80"
        >
          {children}
        </blockquote>
      )
    },
    // Inline only app-managed screenshots; avoid fetching arbitrary remote images in compact cards.
    img: ({ alt, src }) => {
      if (!isTrustedCompactImageSrc(src)) {
        if (!src) {
          return alt ? <span>{alt}</span> : null
        }
        return (
          <a
            href={src || undefined}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 text-foreground/80 hover:text-foreground"
            onClick={(e) => handleMarkdownAnchorClick(e, src, onLinkClick)}
            onAuxClick={(e) => handleMarkdownAnchorAuxClick(e, src, onLinkClick)}
          >
            {alt || src}
          </a>
        )
      }

      if (expandImages) {
        return (
          <ExpandableMarkdownImage
            src={src}
            alt={alt}
            triggerClassName="my-1"
            className="max-h-32 max-w-full rounded-sm object-contain outline outline-1 outline-border/70"
          />
        )
      }

      const image = (
        <img
          src={src}
          alt={alt ?? ''}
          className="my-1 max-h-32 max-w-full rounded-sm object-contain outline outline-1 outline-border/70"
        />
      )
      return src ? (
        <a
          href={src || undefined}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => handleMarkdownAnchorClick(e, src, onLinkClick)}
          onAuxClick={(e) => handleMarkdownAnchorAuxClick(e, src, onLinkClick)}
        >
          {image}
        </a>
      ) : (
        image
      )
    },
    // Contain GFM tables with scrolling so wide content cannot expand narrow sidebar cards.
    table: ({ node, children }) => (
      <div className="my-1 max-w-full overflow-x-auto">
        <table
          dir={markdownNodeDirection(node)}
          className="text-[10px] border-collapse [&_td]:border [&_td]:border-border/40 [&_td]:px-1 [&_td]:py-0.5 [&_th]:border [&_th]:border-border/40 [&_th]:px-1 [&_th]:py-0.5 [&_th]:font-semibold [&_th]:text-start"
        >
          {children}
        </table>
      </div>
    ),
    ...MARKDOWN_TABLE_CELL_COMPONENTS
  } satisfies Components
}

function isOneRowKpiStatTable(node: Element | undefined): boolean {
  if (!node || node.tagName !== 'table') {
    return false
  }
  const sections = node.children.filter((child): child is Element => child.type === 'element')
  const thead = sections.find((section) => section.tagName === 'thead')
  const tbody = sections.find((section) => section.tagName === 'tbody')
  if (!thead || !tbody) {
    return false
  }
  const headRows = thead.children.filter(
    (child): child is Element => child.type === 'element' && child.tagName === 'tr'
  )
  const bodyRows = tbody.children.filter(
    (child): child is Element => child.type === 'element' && child.tagName === 'tr'
  )
  if (headRows.length !== 1 || bodyRows.length !== 1) {
    return false
  }
  const headers = headRows[0].children.filter(
    (child): child is Element => child.type === 'element' && child.tagName === 'th'
  )
  return headers.length >= 2 && headers.length <= 4
}

export function createDocumentCommentMarkdownComponents(
  onLinkClick?: CommentMarkdownLinkClickHandler,
  renderCodeBlock?: DocumentCodeBlockRenderer,
  embedMedia = true
): Components {
  return {
    p: ({ node, children }) => (
      <p dir={markdownNodeDirection(node)} className="my-2 first:mt-0 last:mb-0">
        {children}
      </p>
    ),
    a: ({ node, href, children }) =>
      embedMedia && isGitHubUserAttachmentVideoLink(href, children) ? (
        // GitHub APIs return uploaded videos as links; embed them as GitHub’s renderer does.
        <GitHubUserAttachmentVideo href={href} onLinkClick={onLinkClick}>
          {children}
        </GitHubUserAttachmentVideo>
      ) : (
        <a
          dir={markdownNodeDirection(node)}
          href={href || undefined}
          target="_blank"
          rel="noreferrer"
          className="text-primary underline underline-offset-[3px] decoration-primary/35 transition-colors hover:text-primary/85 hover:decoration-primary"
          onClick={(e) => handleMarkdownAnchorClick(e, href, onLinkClick)}
          onAuxClick={(e) => handleMarkdownAnchorAuxClick(e, href, onLinkClick)}
        >
          <InsideMarkdownAnchorContext value={true}>{children}</InsideMarkdownAnchorContext>
        </a>
      ),
    code: CommentMarkdownDocumentCode,
    pre: ({ node, children }) => (
      <CommentMarkdownDocumentPre
        renderCodeBlock={renderCodeBlock}
        renderDefaultCarouselImage={(image) => (
          <DocumentMarkdownImage alt={image.alt} src={image.src} onLinkClick={onLinkClick} />
        )}
        node={node}
      >
        {children}
      </CommentMarkdownDocumentPre>
    ),
    ul: ({ node, children }) => (
      <MarkdownList tag="ul" node={node} kvFactSheet className="my-2.5 ms-5 list-disc space-y-1.5">
        {children}
      </MarkdownList>
    ),
    ol: ({ node, children, start }) => (
      <MarkdownList
        tag="ol"
        node={node}
        start={start}
        className="my-2.5 ms-5 list-decimal space-y-1.5"
      >
        {children}
      </MarkdownList>
    ),
    li: ({ node, children }) => (
      <MarkdownListItem node={node} className="leading-relaxed [&>input]:pointer-events-none">
        {children}
      </MarkdownListItem>
    ),
    ...DOCUMENT_HEADING_COMPONENTS,
    hr: () => (
      <hr className="my-5 h-px border-0 bg-gradient-to-r from-transparent via-border to-transparent" />
    ),
    blockquote: ({ node, children }) => {
      const calloutKind = readGitHubCalloutKind(node?.properties.dataCallout)
      const dir = markdownNodeDirection(node)
      return calloutKind ? (
        <MarkdownGitHubCallout dir={dir} kind={calloutKind} className="my-3 border-s-2 ps-3">
          {children}
        </MarkdownGitHubCallout>
      ) : (
        <blockquote
          dir={dir}
          className="my-3.5 rounded-lg border border-border/60 border-s-[3px] border-s-theme-accent/70 bg-muted/30 px-4 py-2.5 text-foreground/90 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
        >
          {children}
        </blockquote>
      )
    },
    img: ({ alt, src }) => <DocumentMarkdownImage alt={alt} src={src} onLinkClick={onLinkClick} />,
    // Contain document GFM tables even in wider dashboard dialogs.
    table: ({ node, children }) => (
      <div
        data-markdown-table-card="true"
        data-kpi-stat-table={isOneRowKpiStatTable(node) ? 'true' : undefined}
        className="my-3.5 max-w-full overflow-x-auto rounded-lg border border-border/65 shadow-xs"
      >
        <table
          dir={markdownNodeDirection(node)}
          className="min-w-full border-separate border-spacing-0 text-[13px] tabular-nums [&_tbody_tr:hover_td]:bg-accent/35 [&_tbody_tr:last-child_td]:border-b-0 [&_tbody_tr:nth-child(even)_td]:bg-muted/20 [&_td]:border-b [&_td]:border-e [&_td]:border-border/40 [&_td]:px-3.5 [&_td]:py-2 [&_td]:transition-colors [&_td:last-child]:border-e-0 [&_th]:border-b [&_th]:border-e [&_th]:border-border/50 [&_th]:bg-muted/55 [&_th]:px-3.5 [&_th]:py-2 [&_th]:text-start [&_th]:text-xs [&_th]:font-semibold [&_th]:tracking-wide [&_th]:text-muted-foreground [&_th:last-child]:border-e-0"
        >
          {children}
        </table>
      </div>
    ),
    ...MARKDOWN_TABLE_CELL_COMPONENTS
  }
}

export const compactCommentMarkdownComponents: Components = createCompactCommentMarkdownComponents()
export const documentCommentMarkdownComponents: Components =
  createDocumentCommentMarkdownComponents()

export function selectCommentMarkdownComponents({
  variant,
  onLinkClick,
  renderCodeBlock,
  expandImages
}: {
  variant: 'compact' | 'document'
  onLinkClick?: CommentMarkdownLinkClickHandler
  renderCodeBlock?: DocumentCodeBlockRenderer
  expandImages: boolean
}): Components {
  if (variant === 'document') {
    return onLinkClick || renderCodeBlock
      ? createDocumentCommentMarkdownComponents(onLinkClick, renderCodeBlock)
      : documentCommentMarkdownComponents
  }
  return onLinkClick || expandImages
    ? createCompactCommentMarkdownComponents(onLinkClick, expandImages)
    : compactCommentMarkdownComponents
}
