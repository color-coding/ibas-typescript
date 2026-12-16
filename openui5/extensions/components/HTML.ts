/**
 * @license
 * Copyright Color-Coding Studio. All Rights Reserved.
 *
 * Use of this source code is governed by an Apache License, Version 2.0
 * that can be found in the LICENSE file at http://www.apache.org/licenses/LICENSE-2.0
 */
namespace sap {
    export namespace extension {
        export namespace core {
            /**
             * HTML
             */
            sap.ui.core.HTML.extend("sap.extension.core.HTML", {
                metadata: {
                    properties: {
                    },
                    events: {}
                },
                renderer: {
                },
            });
            /**
             * Markdown 预览
             */
            HTML.extend("sap.extension.core.Markdown", {
                metadata: {
                    properties: {
                        /** Markdown 内容 */
                        markdown: { type: "string", defaultValue: "" },
                    },
                    events: {}
                },
                renderer: {
                },
                /** 设置 Markdown 内容 */
                setMarkdown(this: Markdown, value: string): Markdown {
                    this.setProperty("markdown", value, true);
                    this.setContent(this.toHtml(value));
                    return this;
                },
                /** Markdown 转 HTML */
                toHtml(this: Markdown, value: string): string {
                    if (ibas.objects.isNull(value) || value.length === 0) {
                        return "";
                    }
                    let escapeHtml: (text: string) => string = (text: string): string =>
                        text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");
                    const inline = (text: string): string => {
                        const tokens = /`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
                        let output = "";
                        let end = 0;
                        let match: RegExpExecArray;
                        while ((match = tokens.exec(text)) !== null) {
                            output += escapeHtml(text.slice(end, match.index));
                            if (match[1] !== undefined) {
                                output += "<code>" + escapeHtml(match[1]) + "</code>";
                            } else if (match[2] !== undefined) {
                                const url = /^(https?:|mailto:|\/|#)/i.test(match[3]) ? match[3] : "#";
                                output += '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(match[2]) + "</a>";
                            } else if (match[4] !== undefined) {
                                output += "<strong>" + escapeHtml(match[4]) + "</strong>";
                            } else {
                                output += "<em>" + escapeHtml(match[5]) + "</em>";
                            }
                            end = match.index + match[0].length;
                        }
                        return output + escapeHtml(text.slice(end));
                    };
                    let lines: string[] = value.replace(/\r\n/g, "\n").split("\n");
                    let result: string[] = [];
                    let listType: string = "";
                    let inCode: boolean = false;
                    let codeLines: string[] = [];
                    let closeList: () => void = (): void => {
                        if (listType.length > 0) {
                            result.push(ibas.strings.format("</{0}>", listType));
                            listType = "";
                        }
                    };
                    for (let line of lines) {
                        if (/^\s*```/.test(line)) {
                            if (inCode) {
                                result.push(ibas.strings.format("<pre><code>{0}</code></pre>",
                                    escapeHtml(codeLines.join("\n"))));
                                codeLines = [];
                            } else {
                                closeList();
                            }
                            inCode = !inCode;
                            continue;
                        }
                        if (inCode) {
                            codeLines.push(line);
                            continue;
                        }
                        let unordered: RegExpMatchArray = line.match(/^\s*[-*]\s+(.+)$/);
                        let ordered: RegExpMatchArray = line.match(/^\s*\d+\.\s+(.+)$/);
                        if (unordered || ordered) {
                            let currentType: string = unordered ? "ul" : "ol";
                            if (listType !== currentType) {
                                closeList();
                                listType = currentType;
                                result.push(ibas.strings.format("<{0}>", listType));
                            }
                            result.push(ibas.strings.format("<li>{0}</li>", inline((unordered || ordered)[1])));
                            continue;
                        }
                        closeList();
                        if (/^\s*$/.test(line)) {
                            continue;
                        }
                        let heading: RegExpMatchArray = line.match(/^\s*(#{1,6})\s+(.+)$/);
                        if (heading) {
                            let level: number = heading[1].length;
                            result.push(ibas.strings.format("<h{0}>{1}</h{0}>", level, inline(heading[2])));
                        } else {
                            result.push(ibas.strings.format("<p>{0}</p>", inline(line)));
                        }
                    }
                    if (inCode) {
                        result.push(ibas.strings.format("<pre><code>{0}</code></pre>",
                            escapeHtml(codeLines.join("\n"))));
                    }
                    closeList();
                    return result.join("");
                }
            });
            type FrameWithSource = FrameHTML & { _ownedFrameSource?: { url: string; pdf: boolean } };

            function releaseFrameSource(control: FrameWithSource): void {
                const source = control._ownedFrameSource;
                if (source) {
                    URL.revokeObjectURL(source.url);
                    delete control._ownedFrameSource;
                }
            }

            function renderFrame(control: FrameWithSource, source: string): void {
                let content = "";
                if (source) {
                    const iframe = document.createElement("iframe");
                    iframe.id = control.getFrameId();
                    iframe.width = control.getFrameWidth();
                    iframe.height = control.getFrameHeight();
                    iframe.style.border = "0";
                    // HTML 打印仍需访问内嵌文档的 DOM。浏览器的 PDF 查看器需要单独处理。
                    if (!control._ownedFrameSource?.pdf) {
                        iframe.setAttribute("sandbox", "allow-same-origin allow-modals");
                    }
                    iframe.src = source;
                    content = iframe.outerHTML;
                }
                (<any>HTML.prototype).setContent.call(control, content);
            }

            /**
             * HTML
             */
            HTML.extend("sap.extension.core.FrameHTML", {
                metadata: {
                    properties: {
                        /** 框架源 */
                        frameSrc: { type: "string" },
                        /** 框架宽 */
                        frameWidth: { type: "string", defaultValue: "100%" },
                        /** 框架高 */
                        frameHeight: { type: "string", defaultValue: "100%" },
                    },
                    events: {}
                },
                renderer: {
                },
                /**
                 * 获取框架标识
                 */
                getFrameId(): string {
                    return ibas.strings.format("{0}_frame", this.getId());
                },
                /**
                 * 设置框架源
                 * @param value 值
                 */
                setFrameSrc(this: FrameHTML, value: string | Blob): FrameHTML {
                    const frame = this as FrameWithSource;
                    let url = "";
                    if (value instanceof Blob) {
                        url = URL.createObjectURL(value);
                        releaseFrameSource(this);
                        frame._ownedFrameSource = { url, pdf: value.type.toLowerCase() === "application/pdf" };
                    } else {
                        if (typeof value === "string" && value.trim()) {
                            try {
                                const parsed = new URL(value, document.baseURI);
                                if (parsed.protocol === "https:" || parsed.protocol === "http:" || (parsed.protocol === "blob:" && parsed.origin === window.location.origin)) {
                                    url = parsed.href;
                                }
                            } catch {
                                // 无效地址清空预览。
                            }
                        }
                        if (url === frame._ownedFrameSource?.url) {
                            return this;
                        }
                        releaseFrameSource(this);
                    }
                    this.setProperty("frameSrc", url, true);
                    renderFrame(this, url);
                    return this;
                },
                setFrameWidth(this: FrameHTML, value: string): FrameHTML {
                    this.setProperty("frameWidth", value, true);
                    if (this.getFrameSrc()) {
                        renderFrame(this, this.getFrameSrc());
                    }
                    return this;
                },
                setFrameHeight(this: FrameHTML, value: string): FrameHTML {
                    this.setProperty("frameHeight", value, true);
                    if (this.getFrameSrc()) {
                        renderFrame(this, this.getFrameSrc());
                    }
                    return this;
                },
                setContent(this: FrameHTML, value: string): FrameHTML {
                    releaseFrameSource(this);
                    this.setProperty("frameSrc", "", true);
                    return (<any>HTML.prototype).setContent.call(this, value);
                },
                exit(this: FrameHTML): void {
                    releaseFrameSource(this);
                    (<any>HTML.prototype).exit?.apply(this, arguments);
                }
            });
        }
    }
}
