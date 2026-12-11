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
            export namespace MessageBox {
                export interface IMessageBoxOptions {
                    /** id */
                    id?: string;
                    /** id */
                    timeOut?: number;
                    /** 类型 */
                    type: ibas.emMessageType;
                    /** 标题 */
                    title?: string;
                    /** 动作 */
                    actions?: ibas.emMessageAction[];
                    /** 调用完成 */
                    onCompleted?(action: ibas.emMessageAction): void;
                    /** 详情 */
                    details?: string;
                    /** 延迟选择时间 */
                    latencyTime?: number;
                    /** 默认项 */
                    initialFocus?: ibas.emMessageAction;
                }
                export function error(vMessage: string, mOptions?: IMessageBoxOptions): void {
                    show(vMessage, { ...mOptions, type: ibas.emMessageType.ERROR });
                }
                export function information(vMessage: string, mOptions?: IMessageBoxOptions): void {
                    show(vMessage, { ...mOptions, type: ibas.emMessageType.INFORMATION });
                }
                export function success(vMessage: string, mOptions?: IMessageBoxOptions): void {
                    show(vMessage, { ...mOptions, type: ibas.emMessageType.SUCCESS });
                }
                export function warning(vMessage: string, mOptions?: IMessageBoxOptions): void {
                    show(vMessage, { ...mOptions, type: ibas.emMessageType.WARNING });
                }
                export function show(vMessage: string, mOptions?: IMessageBoxOptions): void {
                    if (ibas.objects.isNull(mOptions)) {
                        mOptions = {
                            type: undefined,
                        };
                    }
                    jQuery.sap.require("sap.m.MessageBox");
                    if (!ibas.strings.isEmpty(vMessage)) {
                        let boCode: string;
                        vMessage = vMessage.replace(/\{(.+?)\}/g, function (value: string): string {
                            if (value.startsWith("{[") && value.endsWith("]}")) {
                                let values: string[] = value.substring(2).split("].[");
                                if (values.length === 2) {
                                    boCode = values[0];
                                }
                            }
                            return ibas.businessobjects.describe(value);
                        });
                        if (!ibas.strings.isEmpty(boCode)) {
                            vMessage = vMessage.replace(/\[[0-9a-zA-Z]+.\]/g, function (value: string): string {
                                if (value.startsWith("[") && value.endsWith("]")) {
                                    let boName: string = ibas.businessobjects.name(boCode);
                                    if (!ibas.strings.equals(boCode, boName)) {
                                        return ibas.strings.format("[{0}]", ibas.businessobjects.resource(boName, value.substring(1, value.length - 1)));
                                    }
                                }
                                return value;
                            });
                        }
                    }
                    const actions = mOptions.actions?.length ? mOptions.actions : [ibas.emMessageAction.OK];
                    const initialFocus = actions.indexOf(mOptions.initialFocus) >= 0 ? mOptions.initialFocus : actions[0];
                    const actionIndex = actions.indexOf(initialFocus);
                    const autoSelect = mOptions.latencyTime > 0;
                    const id = mOptions.id ?? (autoSelect ? "msgbox-" + ibas.uuids.random() : undefined);
                    let timeOut: number;
                    let completed = false;
                    let automaticAction: ibas.emMessageAction;
                    const complete = (action: ibas.emMessageAction): void => {
                        if (completed) {
                            return;
                        }
                        completed = true;
                        clearTimeout(timeOut);
                        mOptions.onCompleted?.(action);
                    };
                    sap.m.MessageBox.show(vMessage, {
                        id,
                        title: mOptions.title,
                        icon: toMessageBoxIcon(mOptions.type),
                        actions: toMessageBoxAction(actions),
                        details: mOptions.details,
                        initialFocus: mOptions.initialFocus != null || autoSelect ? toMessageBoxAction(initialFocus) : undefined,
                        onClose(action: any): void {
                            complete(automaticAction ?? toMessageAction(action));
                        }
                    });
                    if (autoSelect) {
                        const dialog = sap.ui.getCore().byId(id);
                        if (!(dialog instanceof sap.m.Dialog)) {
                            return;
                        }
                        const button: sap.m.Button = dialog.getButtons()[actionIndex];
                        const label = button?.getText();
                        const deadline = Date.now() + mOptions.latencyTime * 1000;
                        const tick = (): void => {
                            if (completed || dialog.isDestroyed()) {
                                return;
                            }
                            const remaining = Math.ceil((deadline - Date.now()) / 1000);
                            if (remaining <= 0) {
                                automaticAction = initialFocus;
                                dialog.close();
                                return;
                            }
                            button?.setText(ibas.strings.format("{0} ({1})", label, remaining));
                            timeOut = setTimeout(tick, 1000);
                        };
                        tick();
                    }
                }
                /** 转换消息类型值  */
                function toMessageBoxIcon(data: ibas.emMessageType): any {
                    switch (data) {
                        case ibas.emMessageType.ERROR:
                            return sap.m.MessageBox.Icon.ERROR;
                        case ibas.emMessageType.INFORMATION:
                            return sap.m.MessageBox.Icon.INFORMATION;
                        case ibas.emMessageType.QUESTION:
                            return sap.m.MessageBox.Icon.QUESTION;
                        case ibas.emMessageType.SUCCESS:
                            return sap.m.MessageBox.Icon.SUCCESS;
                        case ibas.emMessageType.WARNING:
                            return sap.m.MessageBox.Icon.WARNING;
                        default:
                            return sap.m.MessageBox.Icon.NONE;
                    }
                }
                /** 转换消息框动作值 */
                function toMessageBoxAction(data: ibas.emMessageAction | ibas.emMessageAction[]): any {
                    let toValue: Function = function (data: ibas.emMessageAction): any {
                        switch (data) {
                            case ibas.emMessageAction.ABORT:
                                return sap.m.MessageBox.Action.ABORT;
                            case ibas.emMessageAction.CANCEL:
                                return sap.m.MessageBox.Action.CANCEL;
                            case ibas.emMessageAction.CLOSE:
                                return sap.m.MessageBox.Action.CLOSE;
                            case ibas.emMessageAction.DELETE:
                                return sap.m.MessageBox.Action.DELETE;
                            case ibas.emMessageAction.IGNORE:
                                return sap.m.MessageBox.Action.IGNORE;
                            case ibas.emMessageAction.NO:
                                return sap.m.MessageBox.Action.NO;
                            case ibas.emMessageAction.RETRY:
                                return sap.m.MessageBox.Action.RETRY;
                            case ibas.emMessageAction.YES:
                                return sap.m.MessageBox.Action.YES;
                            default:
                                return sap.m.MessageBox.Action.OK;
                        }
                    };
                    if (data instanceof Array) {
                        let values: any = [];
                        for (let item of data) {
                            values.push(toValue(item));
                        }
                        return values;
                    } else {
                        return toValue(data);
                    }
                }
                /** 回转消息框值 */
                function toMessageAction(data: any): ibas.emMessageAction {
                    switch (data) {
                        case sap.m.MessageBox.Action.ABORT:
                            return ibas.emMessageAction.ABORT;
                        case sap.m.MessageBox.Action.CANCEL:
                            return ibas.emMessageAction.CANCEL;
                        case sap.m.MessageBox.Action.CLOSE:
                            return ibas.emMessageAction.CLOSE;
                        case sap.m.MessageBox.Action.DELETE:
                            return ibas.emMessageAction.DELETE;
                        case sap.m.MessageBox.Action.IGNORE:
                            return ibas.emMessageAction.IGNORE;
                        case sap.m.MessageBox.Action.NO:
                            return ibas.emMessageAction.NO;
                        case sap.m.MessageBox.Action.RETRY:
                            return ibas.emMessageAction.RETRY;
                        case sap.m.MessageBox.Action.YES:
                            return ibas.emMessageAction.YES;
                        default:
                            return ibas.emMessageAction.OK;
                    }
                }
            }
        }
    }
}
