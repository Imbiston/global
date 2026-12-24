import React, { useLayoutEffect, useRef } from "react";
import { Box, TextField } from "@mui/material";
import { unified } from "unified";
import remarkParse from "remark-parse";
import EmbeddedImage from "./EmbeddedImage";
import { imageIdFromUrl } from "../api/images";
import "../assets/styles/markdown.css";

const processor = unified().use(remarkParse);

let keyCounter = 0;
const nextKey = () => "md" + keyCounter++;

const Syntax = ({ text }) => <span className="md-syntax">{text}</span>;

const offsets = (node) => ({
  start: node.position.start.offset,
  end: node.position.end.offset,
});

// Renders children of an inline node. Gaps between children positions are
// markdown syntax markers -> rendered faded.
const renderInlineChildren = (src, node) => {
  const out = [];
  const children = node.children || [];
  let prevEnd = node.position.start.offset;

  children.forEach((child) => {
    const { start, end } = offsets(child);
    if (start > prevEnd) {
      out.push(<Syntax key={nextKey()} text={src.slice(prevEnd, start)} />);
    }
    out.push(renderNode(src, child));
    prevEnd = end;
  });

  if (prevEnd < node.position.end.offset) {
    out.push(
      <Syntax
        key={nextKey()}
        text={src.slice(prevEnd, node.position.end.offset)}
      />
    );
  }

  return out;
};

// Wraps a leaf node's value in its syntax markers (faded) + styled content.
const renderMarked = (src, node, Wrapper, extraProps) => {
  const { start, end } = offsets(node);
  const nodeSrc = src.slice(start, end);
  const idx = node.value ? nodeSrc.indexOf(node.value) : -1;

  if (idx === -1) {
    return <Syntax key={nextKey()} text={nodeSrc} />;
  }

  const prefix = nodeSrc.slice(0, idx);
  const suffix = nodeSrc.slice(idx + node.value.length);

  return (
    <React.Fragment key={nextKey()}>
      {prefix && <Syntax text={prefix} />}
      <Wrapper {...extraProps}>{node.value}</Wrapper>
      {suffix && <Syntax text={suffix} />}
    </React.Fragment>
  );
};

const renderBlocks = (src, node) => {
  const out = [];
  const children = node.children || [];
  let prevEnd = node.position.start.offset;

  children.forEach((child) => {
    const { start } = offsets(child);
    if (start > prevEnd) {
      out.push(<Syntax key={nextKey()} text={src.slice(prevEnd, start)} />);
    }
    out.push(renderNode(src, child));
    prevEnd = offsets(child).end;
  });

  if (prevEnd < node.position.end.offset) {
    out.push(
      <Syntax
        key={nextKey()}
        text={src.slice(prevEnd, node.position.end.offset)}
      />
    );
  }

  return out;
};

const renderNode = (src, node) => {
  switch (node.type) {
    case "root":
      return renderBlocks(src, node);

    case "paragraph":
      return <p key={nextKey()}>{renderInlineChildren(src, node)}</p>;

    case "heading": {
      const Tag = "h" + node.depth;
      return <Tag key={nextKey()}>{renderInlineChildren(src, node)}</Tag>;
    }

    case "thematicBreak":
      return <Syntax key={nextKey()} text={src.slice(...Object.values(offsets(node)))} />;

    case "break":
      return <br key={nextKey()} />;

    case "inlineCode":
      return renderMarked(src, node, "code");

    case "code":
      return renderMarked(src, node, "code", { className: "md-block-code" });

    case "html":
      return null;

    case "image": {
      const raw = src.slice(...Object.values(offsets(node)));
      // Keep the markdown source visible (faded) AND render the image —
      // internal /img/<id> URLs go through the RTDB loader.
      const isInternal = node.url && imageIdFromUrl(node.url);
      const safeImg =
        !isInternal && node.url && /^(https?:\/\/)/i.test(node.url)
          ? node.url
          : null;
      return (
        <span key={nextKey()} style={{ display: "block" }}>
          <Syntax text={raw} />
          {"\n"}
          {isInternal ? (
            <EmbeddedImage src={node.url} alt={node.alt || ""} />
          ) : safeImg ? (
            <img
              src={safeImg}
              alt={node.alt || ""}
              className="md-inline-image"
            />
          ) : null}
        </span>
      );
    }

    case "imageReference":
      return (
        <Syntax key={nextKey()} text={src.slice(...Object.values(offsets(node)))} />
      );

    case "strong":
      return <strong key={nextKey()}>{renderInlineChildren(src, node)}</strong>;

    case "emphasis":
      return <em key={nextKey()}>{renderInlineChildren(src, node)}</em>;

    case "delete":
      return <del key={nextKey()}>{renderInlineChildren(src, node)}</del>;

    case "link": {
      const safeHref =
        node.url && /^(https?:|mailto:)/i.test(node.url) ? node.url : null;
      if (!safeHref) {
        return (
          <Syntax key={nextKey()} text={src.slice(...Object.values(offsets(node)))} />
        );
      }
      return (
        <a
          key={nextKey()}
          href={safeHref}
          target="_blank"
          rel="nofollow ugc noopener noreferrer"
          className="md-link"
        >
          {renderInlineChildren(src, node)}
        </a>
      );
    }

    case "linkReference":
      return <Syntax key={nextKey()} text={src.slice(...Object.values(offsets(node)))} />;

    case "blockquote":
      return (
        <blockquote key={nextKey()}>{renderBlocks(src, node)}</blockquote>
      );

    case "list": {
      const items = (node.children || []).map((item) => renderNode(src, item));
      return node.ordered ? (
        <ol key={nextKey()}>{items}</ol>
      ) : (
        <ul key={nextKey()}>{items}</ul>
      );
    }

    case "listItem":
      return <li key={nextKey()}>{renderBlocks(src, node)}</li>;

    case "text":
      return node.value;

    default:
      if (node.children) {
        return <span key={nextKey()}>{renderInlineChildren(src, node)}</span>;
      }
      if (node.value !== undefined) {
        return node.value;
      }
      return (
        <Syntax
          key={nextKey()}
          text={src.slice(...Object.values(offsets(node)))}
        />
      );
  }
};

export const renderMarkdownPreview = (text) => {
  if (!text) return null;

  try {
    const tree = processor.parse(text);
    return renderBlocks(text, tree);
  } catch (err) {
    return text;
  }
};

// TextField with a live markdown preview rendered behind it.
// Syntax markers are shown faded; formatting is applied to the content.
const MarkdownEditor = React.forwardRef(({
  value,
  rows = 4,
  sx,
  inputProps,
  margin,
  ...props
}, forwardedRef) => {
  const previewRef = useRef(null);
  const inputRef = useRef(null);
  const gridRef = useRef(null);

  // Expose the underlying textarea so callers can insert text at the caret
  const setInputRef = (el) => {
    inputRef.current = el;
    if (typeof forwardedRef === "function") forwardedRef(el);
    else if (forwardedRef) forwardedRef.current = el;
  };

  // The preview must overlay the textarea exactly: the MUI TextField wraps
  // the textarea inside an InputBase (border, label notch...), so we measure
  // the textarea's real rectangle and copy its text metrics onto the preview.
  useLayoutEffect(() => {
    const sync = () => {
      const textarea = inputRef.current;
      const preview = previewRef.current;
      const grid = gridRef.current;
      if (!textarea || !preview || !grid) return;

      const computed = getComputedStyle(textarea);
      const propsToCopy = [
        "fontFamily",
        "fontSize",
        "fontWeight",
        "fontStyle",
        "fontVariant",
        "fontFeatureSettings",
        "fontStretch",
        "lineHeight",
        "letterSpacing",
        "wordSpacing",
        "textIndent",
        "paddingTop",
        "paddingRight",
        "paddingBottom",
        "paddingLeft",
        "borderTopWidth",
        "borderRightWidth",
        "borderBottomWidth",
        "borderLeftWidth",
      ];

      propsToCopy.forEach((prop) => {
        preview.style[prop] = computed[prop];
      });

      const taRect = textarea.getBoundingClientRect();
      const gridRect = grid.getBoundingClientRect();
      preview.style.left = `${taRect.left - gridRect.left}px`;
      preview.style.top = `${taRect.top - gridRect.top}px`;
      preview.style.width = `${taRect.width}px`;
      preview.style.height = `${taRect.height}px`;
    };

    sync();

    const observer = new ResizeObserver(sync);
    if (inputRef.current) observer.observe(inputRef.current);
    if (gridRef.current) observer.observe(gridRef.current);

    return () => observer.disconnect();
  });

  const handleScroll = (e) => {
    if (previewRef.current) {
      previewRef.current.scrollTop = e.target.scrollTop;
    }
  };

  const edgeMargin = margin === "normal" ? 2 : margin === "dense" ? 1 : 0;

  return (
    <Box
      ref={gridRef}
      sx={{
        position: "relative",
        display: "grid",
        mt: edgeMargin,
        mb: edgeMargin,
        ...sx,
      }}
    >
      <Box
        ref={previewRef}
        className="md-preview"
        aria-hidden="true"
        sx={{
          position: "absolute",
          overflowX: "hidden",
          overflowY: "scroll",
          pointerEvents: "none",
        }}
      >
        {renderMarkdownPreview(value)}
      </Box>
      <TextField
        {...props}
        inputRef={setInputRef}
        value={value}
        multiline
        rows={rows}
        inputProps={{
          ...(inputProps || {}),
          onScroll: handleScroll,
        }}
        sx={{
          "& textarea": {
            color: "transparent",
            caretColor: "currentColor",
            overflowY: "scroll",
          },
        }}
      />
    </Box>
  );
});

export default MarkdownEditor;
