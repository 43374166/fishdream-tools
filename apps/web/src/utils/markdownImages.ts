/**
 * 将 Markdown 中独占一段的图片转换为带说明文字的 figure，
 * 让图片案例在转图、PDF 与 Word 中都有稳定的标题和留白。
 */
export function enhanceMarkdownImages(doc: Document) {
  doc.querySelectorAll('p').forEach((paragraph) => {
    const meaningfulNodes = Array.from(paragraph.childNodes).filter(
      (node) =>
        node.nodeType !== Node.TEXT_NODE ||
        Boolean((node.textContent || '').trim())
    );
    if (meaningfulNodes.length !== 1) return;

    const only = meaningfulNodes[0];
    if (
      only.nodeType !== Node.ELEMENT_NODE ||
      (only as Element).tagName !== 'IMG'
    ) {
      return;
    }

    const image = only as HTMLImageElement;
    const caption = (
      image.getAttribute('title') ||
      image.getAttribute('alt') ||
      ''
    ).trim();

    const figure = doc.createElement('figure');
    figure.className = 'md-image-figure';
    image.removeAttribute('loading');
    image.setAttribute('decoding', 'async');
    figure.appendChild(image);

    if (caption) {
      const figcaption = doc.createElement('figcaption');
      figcaption.textContent = caption;
      figure.appendChild(figcaption);
    }

    paragraph.replaceWith(figure);
  });
}
