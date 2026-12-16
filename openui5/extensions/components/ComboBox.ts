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
            function clearComboSelection(this: ComboBox, event: KeyboardEvent): void {
                if (!this.getEnabled() || !this.getEditable() || !isSelectionDelete(event) || !this.getBindingValue()) {
                    return;
                }
                const item = this.getSelectedItem();
                if (this.getValue() !== (item?.getText() ?? this.getBindingValue())) {
                    return;
                }
                event.preventDefault();
                this.close();
                this.setBindingValue("");
                this.fireSelectionChange({ selectedItem: null });
                this.fireChangeEvent("", { itemPressed: false });
            }
            /**
             * 下拉框
             */
            sap.m.ComboBox.extend("sap.extension.m.ComboBox", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "string", defaultValue: null }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取绑定值
                 */
                getBindingValue(this: ComboBox): string {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: ComboBox, value: string): ComboBox {
                    const key: string = this.validateProperty("bindingValue", value);
                    const item = this.getItemByKey(key);
                    if (item) {
                        this.setSelectedItem(item);
                    } else {
                        (<any>this).setSelection(null);
                        this.setValue(key);
                        this.setProperty("selectedKey", key);
                    }
                    this.setProperty("bindingValue", key);
                    return this;
                },
                setSelectedKey(this: ComboBox, key: string): ComboBox {
                    return this.setBindingValue(key);
                },
                init(this: ComboBox): void {
                    (<any>sap.m.ComboBox.prototype).init.apply(this, arguments);
                    this.attachBrowserEvent("keydown", clearComboSelection);
                },
                exit(this: ComboBox): void {
                    this.detachBrowserEvent("keydown", clearComboSelection);
                    (<any>sap.m.ComboBox.prototype).exit.apply(this, arguments);
                },
                /** 重写此方法，设置选中值 */
                setSelection(this: ComboBox, value: sap.ui.core.Item): ComboBox {
                    (<any>sap.m.ComboBox.prototype).setSelection.apply(this, arguments);
                    this.setProperty("bindingValue", this.getSelectedKey());
                    return this;
                },
                /** 重写绑定 */
                bindProperty(this: ComboBox, sName: string, oBindingInfo: any): ComboBox {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.ComboBox.prototype.bindProperty.apply(this, arguments);
                    return this;
                },
                oninput(oEvent: any): void {
                    // 处于输入法时，不触发事件
                    if (oEvent?.originalEvent?.isComposing === true) {
                        return;
                    }
                    (<any>sap.m.ComboBox.prototype).oninput.apply(this, arguments);
                },
                applySettings(this: ComboBox, mSettings: any, oScope?: any): ComboBox {
                    sap.m.ComboBox.prototype.applySettings.apply(this, arguments);
                    if (this.getItems().length === 0 && typeof this.loadItems === "function") {
                        this.loadItems();
                    }
                    return this;
                }
            });
            /**
             * 对象属性可选值-下拉框
             */
            ComboBox.extend("sap.extension.m.RepositoryComboBox", {
                metadata: {
                    properties: {
                        /** 业务仓库 */
                        repository: { type: "any" },
                        /** 数据信息 */
                        dataInfo: { type: "any" },
                        /** 查询条件 */
                        criteria: { type: "any" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取业务仓库实例
                 */
                getRepository(this: RepositoryComboBox): ibas.BORepositoryApplication {
                    return this.getProperty("repository");
                },
                /**
                 * 设置业务仓库
                 * @param value 业务仓库实例；业务仓库名称
                 */
                setRepository(this: RepositoryComboBox, value: ibas.BORepositoryApplication | string): RepositoryComboBox {
                    return this.setProperty("repository", repositories.repository(value));
                },
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: RepositoryComboBox): repository.IDataInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: RepositoryComboBox, value: repository.IDataInfo | any): RepositoryComboBox {
                    return this.setProperty("dataInfo", repositories.dataInfo(value));
                },
                /**
                 * 获取查询
                 */
                getCriteria(this: RepositoryComboBox): ibas.ICriteria {
                    return this.getProperty("criteria");
                },
                /**
                 * 设置查询
                 * @param value 查询
                 */
                setCriteria(this: RepositoryComboBox, value: ibas.ICriteria | ibas.ICondition[]): RepositoryComboBox {
                    return this.setProperty("criteria", repositories.criteria(value));
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: RepositoryComboBox): RepositoryComboBox {
                    // UI5 输入过滤时也会调用 loadItems，传入的回调应由原控件执行。
                    if (typeof arguments[0] === "function") {
                        return (<any>sap.m.ComboBox.prototype).loadItems.apply(this, arguments);
                    }
                    const isCurrent = repositories.latestRequest(this);
                    this.destroyItems();
                    repository.fetch(this.getRepository(), this.getDataInfo(), this.getCriteria(), (values) => {
                        if (!isCurrent()) {
                            return;
                        }
                        if (values instanceof Error) {
                            ibas.logger.log(values);
                        } else {
                            for (const item of values) {
                                const existing = this.getItemByKey(item.key);
                                if (existing instanceof ui.core.ListItem) {
                                    existing.setAdditionalText(item.text);
                                } else {
                                    this.addItem(
                                        new SelectItem("", {
                                            key: item.key,
                                            text: item.key,
                                            additionalText: item.text
                                        })
                                    );
                                }
                            }
                            const key = this.getBindingValue();
                            if (key && this.getItemByKey(key) && this.getValue() === key) {
                                this.setBindingValue(key);
                            }
                        }
                    });
                    return this;
                },
                applySettings(this: RepositoryComboBox, mSettings: any): RepositoryComboBox {
                    if (!mSettings) {
                        mSettings = {};
                    }
                    if (mSettings.showSecondaryValues === undefined) {
                        mSettings.showSecondaryValues = true;
                    }
                    if (mSettings.filterSecondaryValues === undefined) {
                        mSettings.filterSecondaryValues = true;
                    }
                    ComboBox.prototype.applySettings.call(this, mSettings);
                    // 包含筛选
                    this.setFilterFunction(function (sTerm: string, oItem: SelectItem): any {
                        return (
                            oItem.getKey().match(new RegExp(sTerm, "i")) ||
                            oItem.getText()?.match(new RegExp(sTerm, "i")) ||
                            oItem.getAdditionalText()?.match(new RegExp(sTerm, "i"))
                        );
                    });
                    return this;
                }
            });
            function initializeMultiDefault(this: MultiComboBox): void {
                if (this.getBindingValue() || this.getSelectedKeys().length || !getDefaultBinding(this)) {
                    return;
                }
                const keys = this.getItems()
                    .filter((item) => item instanceof SelectItem && item.getDefault() && item.getEnabled())
                    .map((item) => item.getKey());
                if (keys.length) {
                    this.setBindingValue(keys.join(this.getDataSeparator()));
                }
            }
            /** 仅重新加载选项时保留已选编码，直接销毁选项仍清除选择。 */
            function reloadMultiItems(input: MultiComboBox): void {
                const keys = input.getSelectedKeys().slice();
                input.destroyItems();
                input.setSelectedKeys(keys);
            }
            /**
             * 多选下拉框（数据分割符）
             */
            sap.m.MultiComboBox.extend("sap.extension.m.MultiComboBox", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "string", defaultValue: null },
                        /** 数据分隔符 */
                        dataSeparator: { type: "string", defaultValue: ibas.DATA_SEPARATOR }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取绑定值
                 */
                getBindingValue(this: MultiComboBox): string {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: MultiComboBox, value: string): MultiComboBox {
                    const keys: string = this.validateProperty("bindingValue", value);
                    this.setSelectedKeys(keys ? keys.split(this.getDataSeparator()) : []);
                    this.setProperty("bindingValue", keys);
                    return this;
                },
                /**
                 * 销毁可选项
                 */
                destroyItems(this: MultiComboBox): MultiComboBox {
                    repositories.latestRequest(this);
                    (<any>sap.m.MultiComboBox.prototype).destroyItems.apply(this, arguments);
                    this.setSelectedKeys([]);
                    return this;
                },
                /** 重写绑定 */
                bindProperty(this: MultiComboBox, sName: string, oBindingInfo: any): MultiComboBox {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.MultiComboBox.prototype.bindProperty.apply(this, arguments);
                    return this;
                },
                oninput(oEvent: any): void {
                    // 处于输入法时，不触发事件
                    if (oEvent?.originalEvent?.isComposing === true) {
                        return;
                    }
                    (<any>sap.m.MultiComboBox.prototype).oninput.apply(this, arguments);
                },
                /** 初始化 */
                init(this: MultiComboBox): void {
                    // 调用基类构造
                    (<any>sap.m.MultiComboBox.prototype).init.apply(this, arguments);
                    function syncKeys(this: MultiComboBox, event: sap.ui.base.Event): void {
                        // 直接删除标签时立即同步，弹窗内仍在完成选择时提交。
                        if (event.getId() === "selectionFinish" || !this.isOpen()) {
                            this.setProperty("bindingValue", this.getSelectedKeys().join(this.getDataSeparator()));
                        }
                    }
                    this.attachModelContextChange(undefined, initializeMultiDefault);
                    this.attachSelectionChange(undefined, syncKeys);
                    this.attachSelectionFinish(undefined, syncKeys);
                },
                applySettings(this: MultiComboBox, mSettings: any, oScope?: any): MultiComboBox {
                    sap.m.MultiComboBox.prototype.applySettings.apply(this, arguments);
                    if (this.getItems().length === 0 && typeof this.loadItems === "function") {
                        this.loadItems();
                    }
                    return this;
                }
            });
            /**
             * 对象属性可选值-多择框
             */
            MultiComboBox.extend("sap.extension.m.PropertyMultiComboBox", {
                metadata: {
                    properties: {
                        /** 对象数据信息 */
                        dataInfo: { type: "any" },
                        /** 属性名称 */
                        propertyName: { type: "string" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: PropertyMultiComboBox): { code: string; name?: string } | string {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: PropertyMultiComboBox, value: { code: string; name?: string } | string): PropertyMultiComboBox {
                    return this.setProperty("dataInfo", value);
                },
                /**
                 * 获取属性名称
                 */
                getPropertyName(this: PropertyMultiComboBox): string {
                    return this.getProperty("propertyName");
                },
                /**
                 * 设置属性名称
                 * @param value 属性名称
                 */
                setPropertyName(this: PropertyMultiComboBox, value: string): PropertyMultiComboBox {
                    return this.setProperty("propertyName", value);
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: PropertyMultiComboBox): PropertyMultiComboBox {
                    if (typeof arguments[0] === "function") {
                        return (<any>sap.m.MultiComboBox.prototype).loadItems.apply(this, arguments);
                    }
                    reloadMultiItems(this);
                    const isCurrent = repositories.latestRequest(this);
                    const dataInfo = this.getDataInfo();
                    const bindingPath = this.getBindingPath("bindingValue");
                    let boInfo: { code: string; name?: string } | string | Function = dataInfo;
                    if (typeof boInfo === "string") {
                        boInfo = {
                            code: boInfo,
                            name: undefined
                        };
                    } else if (typeof boInfo === "function") {
                        boInfo = {
                            code: ibas.objects.typeOf(boInfo).BUSINESS_OBJECT_CODE,
                            name: undefined
                        };
                    }
                    if (!boInfo || !boInfo.code) {
                        return this;
                    }
                    const configuredProperty = this.getPropertyName();
                    let propertyName = configuredProperty;
                    if (ibas.strings.isEmpty(propertyName)) {
                        // 未设置属性则使用绑定的
                        propertyName = this.getBindingPath("bindingValue");
                    }
                    if (ibas.strings.isEmpty(propertyName)) {
                        return this;
                    }
                    let boRepository: shell.bo.IBORepositoryShell = ibas.boFactory.create(shell.bo.BO_REPOSITORY_SHELL);
                    boRepository.fetchBizObjectInfo({
                        user: ibas.variablesManager.getValue(ibas.VARIABLE_NAME_USER_CODE),
                        boCode: ibas.config.applyVariables(boInfo.code),
                        boName: boInfo.name,
                        onCompleted: (opRslt) => {
                            if (
                                !isCurrent() ||
                                this.getDataInfo() !== dataInfo ||
                                this.getPropertyName() !== configuredProperty ||
                                (ibas.strings.isEmpty(configuredProperty) && this.getBindingPath("bindingValue") !== bindingPath)
                            ) {
                                return;
                            }
                            try {
                                if (opRslt.resultCode !== 0) {
                                    throw new Error(opRslt.message);
                                }
                                let boName: string;
                                if (propertyName.indexOf(".") > 0) {
                                    // 属性带路径，则取名称
                                    boName = propertyName.split(".")[0];
                                }
                                for (let data of opRslt.resultObjects) {
                                    if (boName && !ibas.strings.equalsIgnoreCase(data.name, boName)) {
                                        continue;
                                    }
                                    for (let property of data.properties) {
                                        if (ibas.strings.equalsIgnoreCase(propertyName, property.name)) {
                                            if (property.values instanceof Array) {
                                                for (let item of property.values) {
                                                    let sItem: any = this.getItemByKey(item.value);
                                                    if (sItem instanceof ui.core.Item) {
                                                        sItem.setText(item.description);
                                                        if (sItem instanceof SelectItem) {
                                                            sItem.setDefault(item.default);
                                                        }
                                                    } else {
                                                        this.addItem(
                                                            new SelectItem("", {
                                                                key: item.value,
                                                                text: ibas.strings.isEmpty(item.description) ? item.value : item.description,
                                                                default: item.default
                                                            })
                                                        );
                                                    }
                                                }
                                            }
                                            break;
                                        }
                                    }
                                    initializeMultiDefault.call(this);
                                    return;
                                }
                            } catch (error) {
                                ibas.logger.log(error);
                            }
                        }
                    });
                    return this;
                },
                applySettings(this: PropertyMultiComboBox, mSettings: any, oScope?: any): PropertyMultiComboBox {
                    if (typeof mSettings.loadItems !== "function") {
                        mSettings.loadItems = this.loadItems;
                    }
                    MultiComboBox.prototype.applySettings.apply(this, arguments);
                    return this;
                }
            });
            /**
             * 对象属性可选值-多择框
             */
            MultiComboBox.extend("sap.extension.m.RepositoryMultiComboBox", {
                metadata: {
                    properties: {
                        /** 业务仓库 */
                        repository: { type: "any" },
                        /** 数据信息 */
                        dataInfo: { type: "any" },
                        /** 查询条件 */
                        criteria: { type: "any" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取业务仓库实例
                 */
                getRepository(this: RepositoryMultiComboBox): ibas.BORepositoryApplication {
                    return this.getProperty("repository");
                },
                /**
                 * 设置业务仓库
                 * @param value 业务仓库实例；业务仓库名称
                 */
                setRepository(this: RepositoryMultiComboBox, value: ibas.BORepositoryApplication | string): RepositoryMultiComboBox {
                    return this.setProperty("repository", repositories.repository(value));
                },
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: RepositoryMultiComboBox): repository.IDataInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: RepositoryMultiComboBox, value: repository.IDataInfo | any): RepositoryMultiComboBox {
                    return this.setProperty("dataInfo", repositories.dataInfo(value));
                },
                /**
                 * 获取查询
                 */
                getCriteria(this: RepositoryMultiComboBox): ibas.ICriteria {
                    return this.getProperty("criteria");
                },
                /**
                 * 设置查询
                 * @param value 查询
                 */
                setCriteria(this: RepositoryMultiComboBox, value: ibas.ICriteria | ibas.ICondition[]): RepositoryMultiComboBox {
                    return this.setProperty("criteria", repositories.criteria(value));
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: RepositoryMultiComboBox): RepositoryMultiComboBox {
                    if (typeof arguments[0] === "function") {
                        return (<any>sap.m.MultiComboBox.prototype).loadItems.apply(this, arguments);
                    }
                    reloadMultiItems(this);
                    const isCurrent = repositories.latestRequest(this);
                    repository.fetch(this.getRepository(), this.getDataInfo(), this.getCriteria(), (values) => {
                        if (!isCurrent()) {
                            return;
                        }
                        if (values instanceof Error) {
                            ibas.logger.log(values);
                        } else {
                            for (let item of values) {
                                let sItem: any = this.getItemByKey(item.key);
                                if (sItem instanceof ui.core.Item) {
                                    sItem.setText(item.text);
                                    sItem.setTooltip(ibas.strings.format("{0} - {1}", item.key, item.text));
                                } else {
                                    this.addItem(
                                        new SelectItem("", {
                                            key: item.key,
                                            text: item.text,
                                            tooltip: ibas.strings.format("{0} - {1}", item.key, item.text)
                                        })
                                    );
                                }
                            }
                        }
                    });
                    return this;
                }
            });
        }
    }
}
