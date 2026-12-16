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
            function resolvePlaceholder(item: sap.ui.core.Item): void {
                if (item.data("_placeholderItem")) {
                    item.data("_placeholderItem", null);
                    item.setEnabled(true);
                }
            }

            function updateSelectTooltip(select: Select): void {
                const tooltip = select.getSelectedItem()?.getTooltip();
                if (tooltip) {
                    select.setTooltip(tooltip);
                    select.data("_itemTooltip", tooltip);
                } else if (select.data("_itemTooltip")) {
                    if (select.getTooltip() === select.data("_itemTooltip")) {
                        select.destroyTooltip();
                    }
                    select.data("_itemTooltip", null);
                }
            }

            function defaultSelectItem(select: Select): sap.ui.core.Item {
                if (!select.getForceSelection()) {
                    return null;
                }
                const items = select.getItems().filter((item) => item.getEnabled() && !item.data("_placeholderItem"));
                return items.find((item) => item instanceof SelectItem && item.getDefault()) ?? items[0] ?? null;
            }

            /** 让 UI5 提交选择，避免失焦时重复触发 change。 */
            function SelectClearSelection(this: Select, event: KeyboardEvent): void {
                if (!this.getEditable() || !this.getEnabled() || !isSelectionDelete(event, true)) {
                    return;
                }
                event.preventDefault();
                this.close();
                const item = defaultSelectItem(this);
                if (this.getSelectedKey() !== (item?.getKey() ?? "")) {
                    (<any>this).setSelection(item);
                    (<any>this)._checkSelectionChange();
                }
            }

            /** 只为可编辑的新记录初始化空值，保留手动编号 0 等已赋值的字段。 */
            export function getDefaultBinding(
                control: Input | Select | MultiComboBox,
                name: string = "bindingValue",
                owner: sap.ui.core.Control = control
            ): sap.ui.model.PropertyBinding {
                const binding = owner.getBinding(name);
                if (
                    !control.getEditable() ||
                    !control.getEnabled() ||
                    !(binding instanceof sap.ui.model.PropertyBinding) ||
                    !binding.isResolved() ||
                    binding.getBindingMode() !== sap.ui.model.BindingMode.TwoWay
                ) {
                    return;
                }
                const data = binding.isRelative() ? binding.getContext()?.getObject() : binding.getModel().getProperty("/");
                if (data?.isNew === true && ibas.strings.isEmpty(binding.getValue())) {
                    return binding;
                }
            }

            /** 模型和选项可能先后到达，组合控件由外层币种绑定决定是否回填。 */
            function initializeSelectDefault(select: Select): void {
                if (!select.getForceSelection() || select.getBindingValue() || select.getSelectedKey()) {
                    return;
                }
                const parent = select.getParent();
                if (parent instanceof CurrencyRateSelect) {
                    if (parent.getCurrency() || (parent.isBound("currency") && !getDefaultBinding(select, "currency", parent))) {
                        return;
                    }
                } else if (select.isBound("bindingValue") || select.isBound("selectedKey")) {
                    if (!getDefaultBinding(select, select.isBound("bindingValue") ? "bindingValue" : "selectedKey")) {
                        return;
                    }
                }
                const item = defaultSelectItem(select);
                // 编号查询失败时仍允许手动选择，但不能把它当作已确认的默认系列。
                if (select instanceof SeriesSelect && item instanceof SelectItem && !item.getDefault()) {
                    return;
                }
                if (item && parent instanceof CurrencyRateSelect) {
                    parent.setCurrency(item.getKey());
                } else if (item) {
                    select.setSelectedItem(item);
                }
            }

            function DefaultValueModelContextChange(this: Select): void {
                initializeSelectDefault(this);
            }
            sap.ui.core.ListItem.extend("sap.extension.m.SelectItem", {
                metadata: {
                    properties: {
                        default: { type: "boolean" }
                    },
                    events: {}
                },
                /** 是否为默认值 */
                getDefault(): boolean {
                    return this.getProperty("default");
                },
                /** 设置为默认值 */
                setDefault(value: boolean): SelectItem {
                    return this.setProperty("default", value);
                }
            });
            /**
             * 选择框
             */
            sap.m.Select.extend("sap.extension.m.Select", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "string", defaultValue: null }
                    },
                    events: {
                        valuePaste: {
                            parameters: {
                                data: {
                                    type: "any"
                                }
                            }
                        }
                    }
                },
                renderer: {},
                /**
                 * 获取绑定值
                 */
                getBindingValue(this: Select): string {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: Select, value: string): Select {
                    const key: string = this.validateProperty("bindingValue", value);
                    const selectedKey = this instanceof CurrencySelect ? ((this as CurrencyControl)._currencyKeys?.get(key) ?? key) : key;
                    sap.m.Select.prototype.setSelectedKey.call(this, selectedKey);
                    this.setProperty("bindingValue", key || this.getSelectedKey());
                    updateSelectTooltip(this);
                    return this;
                },
                /** 重写此方法，设置选中值 */
                setSelection(this: Select, value: sap.ui.core.Item): Select {
                    const previous = this.getSelectedItem();
                    (<any>sap.m.Select.prototype).setSelection.apply(this, arguments);
                    if (previous && previous.data("_placeholderItem") && previous !== this.getSelectedItem()) {
                        this.removeItem(previous)?.destroy();
                    }
                    const key = this.getSelectedKey();
                    // ISO 只用于匹配货币选项，异步回填不能改写原业务编码。
                    if (!(this instanceof CurrencySelect) || (this as CurrencyControl)._currencyKeys?.get(this.getBindingValue()) !== key) {
                        this.setProperty("bindingValue", key);
                    }
                    updateSelectTooltip(this);
                    return this;
                },
                /** 重写绑定 */
                bindProperty(this: Select, sName: string, oBindingInfo: any): Select {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.Select.prototype.bindProperty.apply(this, arguments);
                    return this;
                },
                isEmptyValue(value: any): boolean {
                    return ibas.strings.isEmpty(value);
                },
                _isKeyAvailable(this: Select, sKey: string): boolean {
                    const available = (<any>sap.m.Select.prototype)._isKeyAvailable.apply(this, arguments);
                    if (!available && !ibas.strings.isEmpty(sKey)) {
                        const item = new SelectItem("", { key: sKey, text: sKey, enabled: false });
                        item.data("_placeholderItem", true);
                        this.addItem(item);
                        return true;
                    }
                    return available;
                },
                getDefaultSelectedItem(this: Select): sap.ui.core.Item {
                    // 绑定控件在模型和选项就绪时初始化，避免 UI5 在渲染过程中改写空值。
                    if (this.isBound("bindingValue") || this.isBound("selectedKey") || this.getParent() instanceof CurrencyRateSelect) {
                        return null;
                    }
                    return defaultSelectItem(this);
                },
                /** 重构设置 */
                applySettings(this: Select): Select {
                    sap.m.Select.prototype.applySettings.apply(this, arguments);
                    if (typeof this.loadItems === "function" && this.getItems().length === 0) {
                        this.loadItems();
                    }
                    return this;
                },
                attachBrowserEvent(this: Select): Select {
                    // 重复注册则跳过
                    if (ibas.arrays.create((<any>this).aBindParameters).contain((c) => c.fnHandler === arguments[1])) {
                        return this;
                    }
                    return sap.m.Select.prototype.attachBrowserEvent.apply(this, arguments);
                },
                init(this: Select): void {
                    this.attachBrowserEvent("keydown", SelectClearSelection);
                    (<any>sap.m.Select.prototype).init.apply(this, arguments);
                    this.attachModelContextChange(undefined, DefaultValueModelContextChange);
                },
                exit(this: Select): void {
                    this.detachBrowserEvent("keydown", SelectClearSelection);
                    this.detachModelContextChange(DefaultValueModelContextChange);
                    (<any>sap.m.Select.prototype).exit.apply(this, arguments);
                },
                onpaste(this: Input, oEvent: any): void {
                    this.fireValuePaste({ data: typeof oEvent.originalEvent === "string" ? oEvent.originalEvent : oEvent.originalEvent.clipboardData.getData("text") });
                }
            });
            /**
             * 枚举数据-选择框
             */
            Select.extend("sap.extension.m.EnumSelect", {
                metadata: {
                    properties: {
                        /** 枚举类型 */
                        enumType: { type: "any" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取枚举类型
                 */
                getEnumType(this: EnumSelect): any {
                    return this.getProperty("enumType");
                },
                /**
                 * 设置枚举类型
                 * @param value 枚举类型
                 */
                setEnumType(this: EnumSelect, value: any): EnumSelect {
                    return this.setProperty("enumType", value);
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: EnumSelect, value: string): EnumSelect {
                    return Select.prototype.setBindingValue.apply(this, arguments);
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: EnumSelect): EnumSelect {
                    this.destroyItems();
                    let enumType: any = this.getEnumType();
                    if (ibas.objects.isNull(enumType)) {
                        return this;
                    }
                    for (let item in enumType) {
                        if (ibas.objects.isNull(item)) {
                            continue;
                        }
                        let key: any = item;
                        let text: any = enumType[key];
                        if (typeof key !== "string" || typeof text !== "string") {
                            continue;
                        }
                        if (!isNaN(Number(key))) {
                            key = Number(key);
                        }
                        this.addItem(
                            new SelectItem("", {
                                key: key,
                                text: ibas.enums.describe(enumType, key),
                                tooltip: ibas.strings.format("{0} - {1}", key, ibas.enums.describe(enumType, key))
                            })
                        );
                    }
                    return this;
                }
            });
            /**
             * 业务仓库数据-选择框
             */
            Select.extend("sap.extension.m.RepositorySelect", {
                metadata: {
                    properties: {
                        /** 业务仓库 */
                        repository: { type: "any" },
                        /** 数据信息 */
                        dataInfo: { type: "any" },
                        /** 查询条件 */
                        criteria: { type: "any" },
                        /** 强制选择 */
                        forceSelection: {
                            type: "boolean",
                            group: "Behavior",
                            defaultValue: false
                        }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取业务仓库实例
                 */
                getRepository(this: RepositorySelect): ibas.BORepositoryApplication {
                    return this.getProperty("repository");
                },
                /**
                 * 设置业务仓库
                 * @param value 业务仓库实例；业务仓库名称
                 */
                setRepository(this: RepositorySelect, value: ibas.BORepositoryApplication | string): RepositorySelect {
                    return this.setProperty("repository", repositories.repository(value));
                },
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: RepositorySelect): repository.IDataInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: RepositorySelect, value: repository.IDataInfo | any): RepositorySelect {
                    return this.setProperty("dataInfo", repositories.dataInfo(value));
                },
                /**
                 * 获取查询
                 */
                getCriteria(this: RepositorySelect): ibas.ICriteria {
                    return this.getProperty("criteria");
                },
                /**
                 * 设置查询
                 * @param value 查询
                 */
                setCriteria(this: RepositorySelect, value: ibas.ICriteria | ibas.ICondition[]): RepositorySelect {
                    return this.setProperty("criteria", repositories.criteria(value));
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: RepositorySelect, value: string): RepositorySelect {
                    return Select.prototype.setBindingValue.apply(this, arguments);
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: RepositorySelect): RepositorySelect {
                    const isCurrent = repositories.latestRequest(this);
                    this.destroyItems();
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
                                    resolvePlaceholder(sItem);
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
                        initializeSelectDefault(this);
                        updateSelectTooltip(this);
                    });
                    return this;
                }
            });
            /**
             * 对象属性可选值-选择框
             */
            Select.extend("sap.extension.m.PropertySelect", {
                metadata: {
                    properties: {
                        /** 对象数据信息 */
                        dataInfo: { type: "any" },
                        /** 属性名称 */
                        propertyName: { type: "string" },
                        /** 强制选择 */
                        forceSelection: {
                            type: "boolean",
                            group: "Behavior",
                            defaultValue: false
                        }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: PropertySelect): { code: string; name?: string } | string {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: PropertySelect, value: { code: string; name?: string } | string): PropertySelect {
                    return this.setProperty("dataInfo", value);
                },
                /**
                 * 获取属性名称
                 */
                getPropertyName(this: PropertySelect): string {
                    return this.getProperty("propertyName");
                },
                /**
                 * 设置属性名称
                 * @param value 属性名称
                 */
                setPropertyName(this: PropertySelect, value: string): PropertySelect {
                    return this.setProperty("propertyName", value);
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: PropertySelect, value: string): PropertySelect {
                    return Select.prototype.setBindingValue.apply(this, arguments);
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: PropertySelect): PropertySelect {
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
                    this.destroyItems();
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
                                                    let sItem: any = this.getItemByKey(String(item.value));
                                                    if (sItem instanceof ui.core.Item) {
                                                        resolvePlaceholder(sItem);
                                                        sItem.setText(item.description || String(item.value));
                                                        if (sItem instanceof SelectItem) {
                                                            sItem.setDefault(item.default);
                                                            sItem.setTooltip(ibas.strings.format("{0} - {1}", item.value, item.description));
                                                        }
                                                    } else {
                                                        this.addItem(
                                                            new SelectItem("", {
                                                                key: item.value,
                                                                text: ibas.strings.isEmpty(item.description) ? item.value : item.description,
                                                                tooltip: ibas.strings.format("{0} - {1}", item.value, item.description),
                                                                default: item.default
                                                            })
                                                        );
                                                    }
                                                    if (item.default === true) {
                                                        // 有默认值设置，则强制选择
                                                        if (this.getForceSelection() === false) {
                                                            this.setForceSelection(true);
                                                        }
                                                    }
                                                }
                                            }
                                            break;
                                        }
                                    }
                                    initializeSelectDefault(this);
                                    updateSelectTooltip(this);
                                    return;
                                }
                            } catch (error) {
                                ibas.logger.log(error);
                            }
                        }
                    });
                    return this;
                }
            });
            /**
             * 对象服务系列-选择框
             */
            Select.extend("sap.extension.m.SeriesSelect", {
                metadata: {
                    properties: {
                        /** 对象编码 */
                        objectCode: { type: "string" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取对象编码
                 */
                getObjectCode(this: SeriesSelect): string {
                    return this.getProperty("objectCode");
                },
                /**
                 * 设置对象编码
                 * @param value 对象编码
                 */
                setObjectCode(this: SeriesSelect, value: string): SeriesSelect {
                    return this.setProperty("objectCode", ibas.config.applyVariables(value));
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: SeriesSelect, value: string): SeriesSelect {
                    // 修正-1值
                    if (ibas.strings.equals(value, "-1")) {
                        value = "0";
                    }
                    return Select.prototype.setBindingValue.apply(this, arguments);
                },
                /** 重构设置 */
                applySettings(this: SeriesSelect, mSettings: any, oScope?: any): SeriesSelect {
                    if (mSettings && mSettings.objectCode) {
                        mSettings.objectCode = ibas.config.applyVariables(mSettings.objectCode);
                    }
                    Select.prototype.applySettings.apply(this, arguments);
                    return this;
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: SeriesSelect): SeriesSelect {
                    const isCurrent = repositories.latestRequest(this);
                    this.destroyItems();
                    let objectCode: string = this.getObjectCode();
                    if (ibas.strings.isEmpty(objectCode)) {
                        return this;
                    }
                    let seriesRepository: any = ibas.boFactory.create("BORepositoryInitialFantasy");
                    let seriesDataInfo: any = {
                        type: "BOSeriesNumbering",
                        key: "Series",
                        text: "SeriesName"
                    };
                    let criteria: ibas.ICriteria = new ibas.Criteria();
                    let condition: ibas.ICondition = criteria.conditions.create();
                    condition.alias = "ObjectCode";
                    condition.value = objectCode;
                    condition = criteria.conditions.create();
                    condition.alias = "Locked";
                    condition.value = ibas.emYesNo.NO.toString();
                    let sort: ibas.ISort = criteria.sorts.create();
                    sort.alias = "Series";
                    sort.sortType = ibas.emSortType.DESCENDING;
                    repository.fetch(seriesRepository, seriesDataInfo, criteria, (values) => {
                        if (!isCurrent() || this.getObjectCode() !== objectCode) {
                            return;
                        }
                        const manual = this.getItemByKey("0");
                        const manualText = ibas.i18n.prop("openui5_manual_series");
                        const manualDefault = !(values instanceof Error) && values.length === 0;
                        if (manual) {
                            resolvePlaceholder(manual);
                            manual.setText(manualText);
                            if (manual instanceof SelectItem) {
                                manual.setDefault(manualDefault);
                            }
                        } else {
                            this.addItem(new SelectItem("", { key: "0", text: manualText, default: manualDefault }));
                        }
                        if (values instanceof Error) {
                            ibas.logger.log(values);
                        } else {
                            for (let item of values) {
                                let sItem: any = this.getItemByKey(item.key);
                                if (sItem instanceof ui.core.Item) {
                                    resolvePlaceholder(sItem);
                                    sItem.setText(item.text);
                                    if (sItem instanceof SelectItem) {
                                        sItem.setDefault(values.lastOrDefault() === item);
                                    }
                                } else {
                                    this.addItem(
                                        new SelectItem("", {
                                            key: item.key,
                                            text: item.text,
                                            default: values.lastOrDefault() === item ? true : undefined
                                        })
                                    );
                                }
                            }
                        }
                        initializeSelectDefault(this);
                        updateSelectTooltip(this);
                    });
                    return this;
                },
                isEmptyValue(value: any): boolean {
                    return !(value > 0);
                }
            });
            /**
             * 重复字符计数-选择框
             */
            Select.extend("sap.extension.m.RepeatCharSelect", {
                metadata: {
                    properties: {
                        /** 选择内容数量 */
                        maxCount: { type: "int", defaultValue: 0 },
                        /** 重复内容 */
                        repeatText: { type: "string" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 加载可选值
                 */
                loadItems(this: RepeatCharSelect): RepeatCharSelect {
                    let vChar: string = this.getRepeatText();
                    if (ibas.strings.isEmpty(vChar)) {
                        return;
                    }
                    this.destroyItems();
                    let count: number = this.getMaxCount();
                    this.addItem(
                        new SelectItem("", {
                            key: 0,
                            text: ""
                        })
                    );
                    let builder: ibas.StringBuilder = new ibas.StringBuilder();
                    for (let i: number = 1; i < count; i++) {
                        builder.append(vChar);
                        this.addItem(
                            new SelectItem("", {
                                key: i,
                                text: builder.toString()
                            })
                        );
                    }
                    return this;
                }
            });
            /**
             * 业务对象属性-选择框
             */
            Select.extend("sap.extension.m.BusinessObjectPropertiesSelect", {
                metadata: {
                    properties: {
                        /** 对象数据信息 */
                        dataInfo: { type: "any" },
                        /** 强制选择 */
                        forceSelection: {
                            type: "boolean",
                            group: "Behavior",
                            defaultValue: false
                        }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: PropertySelect): { code: string; name?: string } | string {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: PropertySelect, value: { code: string; name?: string } | string): PropertySelect {
                    this.setProperty("dataInfo", value);
                    this.loadItems();
                    return this;
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: PropertySelect, value: string): PropertySelect {
                    return Select.prototype.setBindingValue.apply(this, arguments);
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: PropertySelect): PropertySelect {
                    const isCurrent = repositories.latestRequest(this);
                    const dataInfo = this.getDataInfo();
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
                    this.destroyItems();
                    let boRepository: shell.bo.IBORepositoryShell = ibas.boFactory.create(shell.bo.BO_REPOSITORY_SHELL);
                    boRepository.fetchBizObjectInfo({
                        user: ibas.variablesManager.getValue(ibas.VARIABLE_NAME_USER_CODE),
                        boCode: ibas.config.applyVariables(boInfo.code),
                        boName: boInfo.name,
                        onCompleted: (opRslt) => {
                            if (!isCurrent() || this.getDataInfo() !== dataInfo) {
                                return;
                            }
                            try {
                                if (opRslt.resultCode !== 0) {
                                    throw new Error(opRslt.message);
                                }
                                for (let data of opRslt.resultObjects) {
                                    for (let property of data.properties) {
                                        let sItem: any = this.getItemByKey(property.name);
                                        if (sItem instanceof ui.core.Item) {
                                            resolvePlaceholder(sItem);
                                            sItem.setText(property.description);
                                            sItem.setTooltip(ibas.strings.format("{0} - {1}", property.name, property.description));
                                        } else {
                                            this.addItem(
                                                new SelectItem("", {
                                                    key: property.name,
                                                    text: property.description,
                                                    tooltip: ibas.strings.format("{0} - {1}", property.name, property.description)
                                                })
                                            );
                                        }
                                    }
                                }
                                initializeSelectDefault(this);
                                updateSelectTooltip(this);
                            } catch (error) {
                                ibas.logger.log(error);
                            }
                        }
                    });
                    return this;
                },
                /** 重构设置 */
                applySettings(this: Select): Select {
                    sap.m.Select.prototype.applySettings.apply(this, arguments);
                    // 设置对象属性时，加载可选值
                    return this;
                }
            });
            type CurrencyControl = CurrencySelect & {
                _currencyKeys?: Map<string, string>;
                _currencyRepository?: ibas.BORepositoryApplication;
            };
            /**
             * 货币-选择框
             */
            Select.extend("sap.extension.m.CurrencySelect", {
                metadata: {
                    properties: {
                        /** 比例 */
                        columnRatio: { type: "string", defaultValue: "2:3" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 加载可选值
                 */
                loadItems(this: CurrencySelect): CurrencySelect {
                    const isCurrent = repositories.latestRequest(this);
                    const control = this as CurrencyControl;
                    delete control._currencyKeys;
                    this.destroyItems();
                    if (!control._currencyRepository) {
                        control._currencyRepository = ibas.boFactory.create("BORepositoryAccounting");
                    }
                    const currencyDataInfo = { type: "Currency", key: "Code", text: "Name", note: "ISO" };
                    let criteria: ibas.ICriteria = new ibas.Criteria();
                    let condition: ibas.ICondition = criteria.conditions.create();
                    condition.alias = "Activated";
                    condition.value = "YES";
                    repository.batchFetch(control._currencyRepository, currencyDataInfo, criteria, (values) => {
                        if (!isCurrent()) {
                            return;
                        }
                        if (values instanceof Error) {
                            ibas.logger.log(values);
                        } else {
                            const value = this.getBindingValue();
                            const keys = new Map<string, string>();
                            for (const item of values) {
                                keys.set(item.key, item.key);
                            }
                            for (const item of values) {
                                if (item.note && !keys.has(item.note)) {
                                    keys.set(item.note, item.key);
                                }
                            }
                            control._currencyKeys = keys;
                            const deCurrency = ibas.config.get(ibas.CONFIG_ITEM_DEFAULT_CURRENCY, "");
                            for (const item of values) {
                                let option = this.getItemByKey(item.key);
                                if (!option) {
                                    option = new SelectItem("", { key: item.key });
                                    this.addItem(option);
                                }
                                resolvePlaceholder(option);
                                const note = item.note && item.note !== item.key ? ibas.strings.format(" ({0})", item.note) : "";
                                option.setText(item.key);
                                option.setTooltip(ibas.strings.format("{0} - {1}", item.key, item.text + note));
                                if (option instanceof sap.ui.core.ListItem) {
                                    option.setAdditionalText(item.text);
                                }
                                if (option instanceof SelectItem) {
                                    option.setDefault(deCurrency === item.key || deCurrency === item.note);
                                }
                            }
                            if (keys.has(value) && keys.get(value) !== value) {
                                this.setBindingValue(value);
                            }
                        }
                        initializeSelectDefault(this);
                        updateSelectTooltip(this);
                    });
                    return this;
                },
                applySettings(this: Select, mSettings: any): CurrencySelect {
                    if (ibas.objects.isNull(mSettings?.showSecondaryValues)) {
                        if (!mSettings) {
                            mSettings = {};
                        }
                        mSettings.showSecondaryValues = true;
                    }
                    Select.prototype.applySettings.call(this, mSettings);
                    return this;
                }
            });
            const CURRENCY_RATE_TIMEOUT: number = 30000;

            function setCurrencyRateMessage(input: sap.m.Input, state: sap.ui.core.ValueState, message: string): void {
                input.setValueState(state);
                input.setValueStateText(message);
                input.setTooltip(message);
            }

            function currencyRateDate(date: any): number {
                return date instanceof Date && Number.isFinite(date.getTime()) ? date.getTime() : undefined;
            }

            type CurrencyRateControl = CurrencyRateSelect & { getEditable(): boolean; _rateContext?: sap.ui.model.Context };

            /** 换行时各属性依次绑定，等整行就绪后再计算汇率。 */
            function canUpdateRate(control: CurrencyRateSelect, name: string): boolean {
                const rate = control.getBinding("rate");
                if (
                    control.isBound("rate") &&
                    (!(control as CurrencyRateControl).getEditable() ||
                        !(rate instanceof sap.ui.model.PropertyBinding) ||
                        !rate.isResolved() ||
                        rate.getBindingMode() !== sap.ui.model.BindingMode.TwoWay)
                ) {
                    return false;
                }
                if (!control.isBound(name)) {
                    return true;
                }
                const binding = control.getBinding(name);
                if (!binding?.isResolved()) {
                    return false;
                }
                return (
                    !binding.isRelative() || !rate?.isRelative() || binding.getModel() !== rate.getModel() || binding.getContext() === (control as CurrencyRateControl)._rateContext
                );
            }

            /**
             * 货币和汇率-选择框
             */
            core.EditableControl.extend("sap.extension.m.CurrencyRateSelect", {
                metadata: {
                    properties: {
                        /** 日期 */
                        date: { type: "object" },
                        /** 汇率 */
                        rate: { type: "float" },
                        /** 币种 */
                        currency: { type: "string" },
                        /** 本位币 */
                        baseCurrency: { type: "string" }
                    },
                    aggregations: {
                        _currency: { type: "sap.extension.m.CurrencySelect", multiple: false },
                        _rate: { type: "sap.m.Input", multiple: false }
                    },
                    events: {
                        currencyChanged: {
                            parameters: {
                                baseCurrency: {
                                    type: "string"
                                },
                                date: {
                                    type: "object"
                                },
                                currency: {
                                    type: "string"
                                },
                                rate: {
                                    type: "float"
                                }
                            }
                        }
                    }
                },
                renderer: function (this: CurrencyRateSelect, oRm: sap.ui.core.RenderManager, oControl: CurrencyRateSelect): void {
                    oRm.openStart("div", oControl);
                    oRm.style("display", "inline-flex");
                    oRm.style("vertical-align", "bottom");
                    oRm.openEnd();
                    oRm.openStart("div");
                    // oRm.style("width", "5px");
                    oRm.openEnd();
                    oRm.close("div");
                    oRm.openStart("div");
                    oRm.style("width", "50%");
                    oRm.openEnd();
                    oRm.renderControl(<sap.ui.core.Control>oControl.getAggregation("_rate", undefined));
                    oRm.close("div");
                    oRm.openStart("div");
                    oRm.style("width", "50%");
                    oRm.openEnd();
                    oRm.renderControl(<sap.ui.core.Control>oControl.getAggregation("_currency", undefined));
                    oRm.close("div");
                    oRm.openStart("div");
                    oRm.style("width", "10px");
                    oRm.openEnd();
                    oRm.close("div");
                    oRm.close("div");
                },
                applySettings(this: CurrencyRateSelect): void {
                    this.setAggregation(
                        "_rate",
                        new sap.m.Input("", {
                            type: sap.m.InputType.Number,
                            textAlign: sap.ui.core.TextAlign.Right,
                            change(this: sap.m.Input, event: sap.ui.base.Event): void {
                                let source: any = (<any>event.getSource())?.getParent();
                                if (source instanceof CurrencyRateSelect) {
                                    source.setRate(ibas.numbers.valueOf(this.getValue()));
                                }
                            }
                        })
                    );
                    this.setAggregation(
                        "_currency",
                        new CurrencySelect("", {
                            width: "100%",
                            change(this: CurrencySelect, event: sap.ui.base.Event): void {
                                let source: any = (<any>event.getSource())?.getParent();
                                if (source instanceof CurrencyRateSelect) {
                                    if (!ibas.strings.equals(this.getBindingValue(), source.getCurrency())) {
                                        source.setCurrency(this.getBindingValue());
                                    }
                                }
                            }
                        }).addStyleClass("sapUiTinyMarginBegin")
                    );
                    (<any>sap.ui.core.Control.prototype).applySettings.apply(this, arguments);
                },
                getCurrencySelect(): CurrencySelect {
                    return <CurrencySelect>this.getAggregation("_currency");
                },
                getRateInput(): sap.m.Input {
                    return <sap.m.Input>this.getAggregation("_rate");
                },
                setEditable(this: CurrencyRateSelect, value: boolean): CurrencyRateSelect {
                    this.setProperty("editable", value);
                    this.getRateInput().setEditable(value);
                    this.getCurrencySelect().setEditable(value);
                    return this;
                },
                setRate(this: CurrencyRateSelect, value: number, onlyValue: boolean = false): CurrencyRateSelect {
                    this.setProperty("rate", value);
                    const text = data.formatValue(data.Rate, value, "string");
                    const input = this.getRateInput();
                    input.setValue(text);
                    if (onlyValue) {
                        return this;
                    }
                    repositories.latestRequest(this);
                    const currency = this.getCurrency();
                    const baseCurrency = this.getBaseCurrency();
                    if (Number.isFinite(value) && value > 0) {
                        if (!ibas.strings.isEmpty(currency) && !ibas.strings.isEmpty(baseCurrency)) {
                            setCurrencyRateMessage(input, sap.ui.core.ValueState.Success, ibas.i18n.prop("openui5_currency_rate", currency, baseCurrency, text));
                        }
                    } else {
                        setCurrencyRateMessage(
                            input,
                            sap.ui.core.ValueState.Error,
                            ibas.i18n.prop("openui5_currency_no_rate", currency, ibas.dates.toString(this.getDate(), "yyyy-MM-dd"))
                        );
                    }
                    return this;
                },
                setDate(this: CurrencyRateSelect, value: Date, onlyValue: boolean = false): CurrencyRateSelect {
                    const previous = currencyRateDate(this.getDate());
                    const next = currencyRateDate(value);
                    this.setProperty("date", value);
                    if (previous !== next) {
                        repositories.latestRequest(this);
                        if (!onlyValue && canUpdateRate(this, "date")) {
                            if (previous !== undefined) {
                                this.setRate(0, true);
                            }
                            this.fireCurrencyChanged({ date: value });
                        }
                    }
                    return this;
                },
                setCurrency(this: CurrencyRateSelect, value: string, onlyValue: boolean = false): CurrencyRateSelect {
                    const previous = this.getCurrency();
                    if (previous !== value) {
                        repositories.latestRequest(this);
                        const updateRate = canUpdateRate(this, "currency");
                        if (updateRate && !ibas.strings.isEmpty(previous)) {
                            this.setRate(0, true);
                        }
                        this.setProperty("currency", value, true);
                        this.getCurrencySelect().setBindingValue(value);
                        if (!onlyValue && updateRate) {
                            this.fireCurrencyChanged({ currency: value });
                        }
                    }
                    return this;
                },
                setBaseCurrency(this: CurrencyRateSelect, value: string, onlyValue: boolean = false): CurrencyRateSelect {
                    const previous = this.getBaseCurrency();
                    this.setProperty("baseCurrency", value);
                    if (previous !== value) {
                        repositories.latestRequest(this);
                        if (!onlyValue && canUpdateRate(this, "baseCurrency")) {
                            if (!ibas.strings.isEmpty(previous)) {
                                this.setRate(0, true);
                            }
                            this.fireCurrencyChanged({ baseCurrency: value });
                        }
                    }
                    return this;
                },
                init(this: CurrencyRateSelect): void {
                    (<any>sap.ui.core.Control.prototype).init.apply(this, arguments);
                    this.attachModelContextChange(undefined, function (this: CurrencyRateSelect): void {
                        const control = this as CurrencyRateControl;
                        const context = this.getBinding("rate")?.getContext();
                        if (context !== control._rateContext) {
                            control._rateContext = context;
                            repositories.latestRequest(this);
                            if (context && this.getCurrency() && canUpdateRate(this, "currency")) {
                                this.fireCurrencyChanged({ currency: this.getCurrency() });
                            }
                        }
                        initializeSelectDefault(this.getCurrencySelect());
                    });
                    this.attachCurrencyChanged(undefined, (event: sap.ui.base.Event) => {
                        const source: any = event.getSource();
                        if (!(source instanceof CurrencyRateSelect)) {
                            return;
                        }
                        const isCurrent = repositories.latestRequest(source);
                        const input = source.getRateInput();
                        const baseCurrency = source.getBaseCurrency();
                        const currency = source.getCurrency();
                        const date = source.getDate();
                        const dateKey = currencyRateDate(date);
                        if (ibas.strings.isEmpty(baseCurrency)) {
                            setCurrencyRateMessage(input, sap.ui.core.ValueState.Error, ibas.i18n.prop("openui5_currency_no_base_currency"));
                            return;
                        }
                        if (ibas.strings.isEmpty(currency)) {
                            setCurrencyRateMessage(input, sap.ui.core.ValueState.Error, ibas.i18n.prop("openui5_currency_no_currency"));
                            return;
                        }
                        if (source.getRate() > 0) {
                            source.setRate(source.getRate());
                            return;
                        }
                        if (currency === baseCurrency) {
                            source.setRate(1);
                            return;
                        }
                        if (dateKey === undefined) {
                            setCurrencyRateMessage(input, sap.ui.core.ValueState.Error, ibas.i18n.prop("openui5_currency_no_date"));
                            return;
                        }

                        const noRate = ibas.i18n.prop("openui5_currency_no_rate", currency, ibas.dates.toString(date, "yyyy-MM-dd"));
                        if (!(source.loadCurrencyRate instanceof Function)) {
                            setCurrencyRateMessage(input, sap.ui.core.ValueState.Error, noRate);
                            return;
                        }
                        setCurrencyRateMessage(input, sap.ui.core.ValueState.Warning, ibas.i18n.prop("openui5_currency_rate_settting"));
                        let completed = false;
                        const done = (result: number | Error): void => {
                            if (completed) {
                                return;
                            }
                            completed = true;
                            clearTimeout(timer);
                            if (
                                !isCurrent() ||
                                source.getCurrency() !== currency ||
                                source.getBaseCurrency() !== baseCurrency ||
                                currencyRateDate(source.getDate()) !== dateKey ||
                                source.getRate() > 0
                            ) {
                                return;
                            }
                            if (result instanceof Error || !(Number.isFinite(result) && result > 0)) {
                                setCurrencyRateMessage(input, sap.ui.core.ValueState.Error, result instanceof Error ? result.message : noRate);
                            } else {
                                source.setRate(result);
                            }
                        };
                        const timer = setTimeout(() => done(new Error(ibas.i18n.prop("openui5_currency_rate_timeout"))), CURRENCY_RATE_TIMEOUT);
                        try {
                            source.loadCurrencyRate(done);
                        } catch (error) {
                            done(error instanceof Error ? error : new Error(String(error)));
                        }
                    });
                }
            });
        }
    }
}
