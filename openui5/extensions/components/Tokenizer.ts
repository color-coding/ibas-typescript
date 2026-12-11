/**
 * @license
 * Copyright Color-Coding Studio. All Rights Reserved.
 *
 * Use of this source code is governed by an Apache License, Version 2.0
 * that can be found in the LICENSE file at http://www.apache.org/licenses/LICENSE-2.0
 */
namespace sap {
    export namespace extension {
        export namespace m {
            /**
             * 分词器
             */
            sap.m.Tokenizer.extend("sap.extension.m.Tokenizer", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "string", defaultValue: null },
                    },
                    events: {}
                },
                renderer: {
                },
            });
            /**
             * 业务对象Tokenizer
             * 字符串以separator分隔,显示token
             */
            Tokenizer.extend("sap.extension.m.TokenizerSeparator", {
                metadata: {
                    properties: {
                        /** 分隔符 */
                        separator: { type: "string", defaultValue: "," }
                    },
                    events: {
                        deleteToken: {
                            parameters: {}
                        }
                    }
                },
                renderer: {},
                /**
                 * 加载业务对象集合
                 * @param selecteds 业务对象KeyText集合
                 */
                loadTokens(items: ibas.KeyText[]): void {
                    this.destroyTokens();
                    if (items instanceof Array) {
                        let that: any = this;
                        for (let item of items) {
                            if (!(item instanceof ibas.KeyText)) {
                                continue;
                            }
                            this.addToken(
                                new sap.m.Token("", {
                                    key: item.key,
                                    text: item.text,
                                    deselect: function (): void {
                                        that.setBindingValue(that.getBindingValue());
                                    },
                                    delete: function (event: sap.ui.base.Event): void {
                                        const token = event.getSource();
                                        if (!(token instanceof sap.m.Token)) {
                                            return;
                                        }
                                        const separator = that.getSeparator();
                                        const key = token.getKey();
                                        const tokens: string[] = (that.getBindingValue() ?? "").split(separator);
                                        that.setBindingValue(tokens.filter((value) => value && value !== key).join(separator));
                                        that.fireDeleteToken();
                                    }
                                })
                            );
                        }
                    }
                },
                setBindingValue(value: string): void {
                    if (!ibas.strings.isEmpty(value)) {
                        let values: ibas.IList<ibas.KeyText> = new ibas.ArrayList<ibas.KeyText>();
                        for (let text of value.split(this.getSeparator())) {
                            if (ibas.strings.isEmpty(text)) {
                                continue;
                            }
                            values.add(new ibas.KeyText(text));
                        }
                        this.loadTokens(values);
                    } else {
                        this.destroyTokens();
                    }
                    this.setProperty("bindingValue", value);
                }
            });
        }
    }
}
