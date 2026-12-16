/**
 * @license
 * Copyright Color-Coding Studio. All Rights Reserved.
 *
 * Use of this source code is governed by an Apache License, Version 2.0
 * that can be found in the LICENSE file at http://www.apache.org/licenses/LICENSE-2.0
 */
namespace sap {
    export namespace extension {
        export namespace model {
            export const DATA_ROWS: string = "rows";
            type ObservedModel = JSONModel & { _modelListeners?: Map<ibas.Bindable, ibas.IPropertyChangedListener> };

            function weakRefresh(reference: { deref(): JSONModel | undefined }): () => void {
                return () => (<any>reference.deref())?.fireAutoRefresh();
            }

            function bindableData(data: any): Set<ibas.Bindable> {
                const bindables = new Set<ibas.Bindable>();
                const add = (value: any): void => {
                    if (value instanceof ibas.Bindable) {
                        bindables.add(value);
                    }
                };
                if (data instanceof ibas.Bindable) {
                    add(data);
                } else if (Array.isArray(data)) {
                    data.forEach(add);
                } else if (data && typeof data === "object") {
                    for (const key of Object.keys(data)) {
                        const value = data[key];
                        if (Array.isArray(value)) {
                            value.forEach(add);
                        } else {
                            add(value);
                        }
                    }
                }
                return bindables;
            }

            function syncModelListeners(model: ObservedModel, register: (data: ibas.Bindable) => void): void {
                const bindables = bindableData(model.getData());
                const listeners = model._modelListeners;
                if (listeners) {
                    for (const [data, listener] of listeners) {
                        if (!bindables.has(data)) {
                            data.removeListener(listener);
                            listeners.delete(data);
                        }
                    }
                }
                for (const data of bindables) {
                    register(data);
                }
            }
            /**
             * json模型
             */
            sap.ui.model.json.JSONModel.extend("sap.extension.model.JSONModel", {
                constructor: function (): void {
                    sap.ui.model.json.JSONModel.apply(this, arguments);
                    this.forcedRefresh = false;
                },
                metadata: {
                },
                /**
                 * 获取-强制刷新
                 */
                getForcedRefresh(): boolean {
                    return this.forcedRefresh;
                },
                /**
                 * 设置-强制刷新
                 */
                setForcedRefresh(value: boolean): JSONModel {
                    this.forcedRefresh = value;
                    return this;
                },
                /**
                 * 设置数据
                 */
                setData(this: JSONModel, oData: any, bMerge?: boolean): void {
                    sap.ui.model.json.JSONModel.prototype.setData.apply(this, arguments);
                    syncModelListeners(this, (data) => this.registerPropertyChanged(data));
                },
                /**
                 * 获取数据
                 * @param sPath 路径
                 */
                getData(this: JSONModel, path?: string): void {
                    let data: any = sap.ui.model.json.JSONModel.prototype.getData.apply(this, arguments);
                    if (typeof path === "string" && path.length > 0) {
                        if (data) {
                            return data[path];
                        }
                    }
                    return data;
                },
                /**
                 * 增加数据
                 * @param oData 数据
                 */
                addData(this: JSONModel, oData: any | any[], path?: string): void {
                    let sData: any = this.getData();
                    if (ibas.strings.isEmpty(path)) {
                        // 空路径，默认使用row
                        if (!(sData instanceof Array)) {
                            sData = sData?.[DATA_ROWS];
                        }
                    } else if (!ibas.strings.equals("/", path)) {
                        sData = sData?.[path];
                    }
                    if (sData === oData) {
                        this.refresh(true);
                    } else if (sData instanceof Array) {
                        if (oData instanceof Array) {
                            for (let data of oData) {
                                if (data instanceof ibas.Bindable) {
                                    this.registerPropertyChanged(data);
                                }
                                sData.push(data);
                            }
                        } else {
                            if (oData instanceof ibas.Bindable) {
                                this.registerPropertyChanged(oData);
                            }
                            sData.push(oData);
                        }
                        this.refresh(false);
                    } else {
                        // 非集合
                        this.setData(oData);
                        this.refresh(true);
                    }
                },
                /** 自动刷新 */
                fireAutoRefresh(this: JSONModel): void {
                    if (typeof this.getForcedRefresh() === "boolean") {
                        if (this.getForcedRefresh() === true) {
                            this.refresh(true);
                        } else {
                            this.refresh(false);
                        }
                    }
                },
                size(this: JSONModel): number {
                    let sData: any = this.getData();
                    if (sData instanceof Array) {
                        return sData.length;
                    } else if (sData?.[DATA_ROWS] instanceof Array) {
                        return sData[DATA_ROWS].length;
                    } else if (!ibas.objects.isNull(sData)) {
                        return 1;
                    }
                    return 0;
                },
                /** 退出 */
                destroy(this: JSONModel): void {
                    const model = this as ObservedModel;
                    const listeners = model._modelListeners;
                    if (listeners) {
                        for (const [data, listener] of listeners) {
                            data.removeListener(listener);
                        }
                        delete model._modelListeners;
                    }
                    sap.ui.model.json.JSONModel.prototype.destroy.apply(this, arguments);
                },
                registerPropertyChanged(this: JSONModel, data: ibas.Bindable): void {
                    if (!data) {
                        return;
                    }
                    const model = this as ObservedModel;
                    if (!model._modelListeners) {
                        model._modelListeners = new Map();
                    }
                    const listeners = model._modelListeners;
                    if (!listeners.has(data)) {
                        const WeakModelReference = (globalThis as any).WeakRef;
                        const listener: ibas.IPropertyChangedListener = {
                            id: this.getId(),
                            propertyChanged: typeof WeakModelReference === "function" ? weakRefresh(new WeakModelReference(this)) : () => this.fireAutoRefresh()
                        };
                        data.registerListener(listener);
                        listeners.set(data, listener);
                    }
                }
            });
        }
    }
}
