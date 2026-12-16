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
             * 复选框
             */
            sap.m.CheckBox.extend("sap.extension.m.CheckBox", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "boolean", defaultValue: false }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取绑定值
                 */
                getBindingValue(this: CheckBox): boolean {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: CheckBox, value: boolean): CheckBox {
                    repositories.latestRequest(this);
                    sap.m.CheckBox.prototype.setSelected.apply(this, arguments);
                    this.setProperty("bindingValue", value);
                    return this;
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setSelected(this: CheckBox, value: boolean): CheckBox {
                    return this.setBindingValue(value);
                },
                /** 重写绑定 */
                bindProperty(this: CheckBox, sName: string, oBindingInfo: any): CheckBox {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.CheckBox.prototype.bindProperty.apply(this, arguments);
                    return this;
                }
            });
            /**
             * 带提示-复选框
             */
            CheckBox.extend("sap.extension.m.TipsCheckBox", {
                metadata: {
                    properties: {
                        /** 选择时的提示 */
                        tipsOnSelection: { type: "string" }
                    }
                },
                renderer: {},
                /** UI5 在点击后立即发出 select，待确认的值还未写入。 */
                fireSelect(this: TipsCheckBox, parameters: { selected: boolean }): TipsCheckBox {
                    if (!ibas.strings.isEmpty(this.getTipsOnSelection()) && parameters?.selected !== this.getSelected()) {
                        return this;
                    }
                    return (<any>CheckBox.prototype).fireSelect.apply(this, arguments);
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setSelected(this: TipsCheckBox, value: boolean): TipsCheckBox {
                    if (ibas.strings.isEmpty(this.getTipsOnSelection())) {
                        return this.setBindingValue(value);
                    } else if (value !== this.getSelected()) {
                        const model = this.getModel();
                        const context = this.getBindingContext();
                        const isCurrent = repositories.latestRequest(this);
                        MessageBox.show(ibas.i18n.prop(value === true ? "openui5_do_action_continue" : "openui5_undo_action_continue", this.getTipsOnSelection()), {
                            type: ibas.emMessageType.WARNING,
                            title: this.getText(),
                            actions: [ibas.emMessageAction.YES, ibas.emMessageAction.NO],
                            onCompleted: (action) => {
                                if (action === ibas.emMessageAction.YES && isCurrent() && this.getModel() === model && this.getBindingContext() === context) {
                                    this.setBindingValue(value);
                                    this.fireSelect({ selected: value });
                                }
                            }
                        });
                    }
                    return this;
                }
            });
        }
    }
}
