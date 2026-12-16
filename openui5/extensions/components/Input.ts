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
             * 文本框：清除已选择值
             * @param this 文本框
             * @param event 事件
             */
            function InputClearSelection(this: Input, event: KeyboardEvent): void {
                const selectionOnly = this.getShowValueHelp() && this.getValueHelpOnly();
                if (!this.getEditable() || !this.getEnabled() || !isSelectionDelete(event, selectionOnly)) {
                    return;
                }
                const selected = this.getSelectedKey() && this.getValue() === this.getLastValue() && (this instanceof RepositoryInput || this.getSelectedItem());
                if (!selectionOnly && !selected) {
                    return;
                }
                event.preventDefault();
                const defaultItem = selectionOnly && this instanceof PropertyInput ? defaultPropertyItem(this) : undefined;
                if (defaultItem) {
                    if (defaultItem.getKey() !== this.getBindingValue()) {
                        this.setSelectedItem(defaultItem);
                    }
                } else if (this.getBindingValue()) {
                    this.setBindingValue(null);
                    this.fireChangeEvent(this.getValue());
                }
            }
            /** 仅处理整个选项的删除，保留输入法、组合键和局部文本编辑。 */
            export function isSelectionDelete(event: KeyboardEvent, selectionOnly: boolean = false): boolean {
                if (
                    event.isComposing ||
                    (<any>event).originalEvent?.isComposing ||
                    event.ctrlKey ||
                    event.altKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    (event.key !== "Delete" && event.key !== "Backspace")
                ) {
                    return false;
                }
                const target = event.target;
                return (
                    selectionOnly || (target instanceof HTMLInputElement && target.value.length > 0 && target.selectionStart === 0 && target.selectionEnd === target.value.length)
                );
            }
            /**
             * 文本框：粘贴触发建议
             * @param this 文本框
             * @param event 事件
             */
            function InputPasteTriggerSuggest(this: Input, event: KeyboardEvent): void {
                // 粘贴事件，激活sugest事件
                setTimeout(() => {
                    (<any>this)._triggerSuggest(this.getValue());
                }, 0);
            }
            /**
             * 输入框
             */
            sap.m.Input.extend("sap.extension.m.Input", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "string", defaultValue: null },
                        /** 仅值选择，不可输入 */
                        valueHelpOnly: { type: "boolean", defaultValue: true },
                        /** 显示值链接钮 */
                        showValueLink: { type: "boolean", defaultValue: false },
                        /** 禁止浏览器自动填充 */
                        disableAutofill: { type: "boolean", defaultValue: false }
                    },
                    events: {
                        valueLinkRequest: {
                            parameters: {
                                value: {
                                    type: "string"
                                }
                            }
                        },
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
                onAfterRendering(this: Input): void {
                    (<any>sap.m.Input.prototype).onAfterRendering.apply(this, arguments);
                    const control: any = this;
                    if (control.getDisableAutofill() && this.getType() === sap.m.InputType.Password) {
                        const dom: HTMLElement = control.getDomRef();
                        const input: HTMLInputElement = dom?.querySelector("input") as HTMLInputElement;
                        if (input) {
                            input.setAttribute("autocomplete", "new-password");
                        }
                    }
                    if (this.getShowValueLink()) {
                        let icons: any = this.getAggregation("_beginIcon", null);
                        if (!ibas.objects.isNull(icons)) {
                            for (let item of ibas.arrays.create(icons)) {
                                let element: any = document.getElementById(item.getId());
                                if (!ibas.objects.isNull(element)) {
                                    element.removeAttribute("tabindex");
                                    element = element.parentElement;
                                    if (!ibas.objects.isNull(element)) {
                                        element.style.cssText = "height: auto;";
                                    }
                                }
                            }
                        }
                    }
                },
                /**
                 * 设置显示值链接钮
                 * @param value 数据信息
                 */
                setShowValueLink(this: Input, value: boolean): Input {
                    this.setProperty("showValueLink", value);
                    if (value === true) {
                        this.addBeginIcon({
                            src: "sap-icon://shortcut",
                            press(event: sap.ui.base.Event): void {
                                let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                                if (source instanceof sap.ui.core.Icon) {
                                    let parent: any = source.getParent();
                                    if (parent instanceof Input) {
                                        let value: any = parent.getBindingValue();
                                        if (!ibas.strings.isEmpty(value)) {
                                            (<any>parent).fireValueLinkRequest({ value: value });
                                        }
                                    }
                                }
                            }
                        });
                    } else {
                        this.removeAggregation("_beginIcon", undefined, false);
                    }
                    return this;
                },
                /**
                 * 获取绑定值
                 */
                getBindingValue(this: Input): string {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: Input, value: string): Input {
                    sap.m.Input.prototype.setValue.apply(this, arguments);
                    this.setProperty("bindingValue", value);
                    if (this.getShowValueLink() === true) {
                        let icons: any = this.getAggregation("_beginIcon", null);
                        if (!ibas.objects.isNull(icons)) {
                            if (ibas.strings.isEmpty(value)) {
                                for (let item of ibas.arrays.create(icons)) {
                                    if (item instanceof sap.ui.core.Icon) {
                                        item.setVisible(false);
                                    }
                                }
                            } else {
                                for (let item of ibas.arrays.create(icons)) {
                                    if (item instanceof sap.ui.core.Icon) {
                                        item.setVisible(true);
                                    }
                                }
                            }
                        }
                    }
                    return this;
                },
                /**
                 * 设置值
                 * @param value 值
                 */
                setValue(this: Input, value: string): Input {
                    this.setBindingValue(value);
                    return this;
                },
                /** 重写绑定 */
                bindProperty(this: Input, sName: string, oBindingInfo: any): Input {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.Input.prototype.bindProperty.apply(this, arguments);
                    return this;
                },
                /** 重新点击 */
                ontap(oEvent: any): void {
                    let control: any = oEvent ? oEvent.srcControl : null;
                    if (control instanceof sap.ui.core.Control && ibas.strings.isWith(control.getId(), undefined, "-vhi")) {
                        // 仅点击选择图标才调用，值选择
                        (<any>sap.m.Input.prototype).ontap.apply(this, arguments);
                    } else {
                        // 不调用选值窗体
                        (<any>sap.m.InputBase.prototype).ontap.apply(this, arguments);
                    }
                },
                /** entry */
                onsapenter(this: Input, oEvent: any): void {
                    if ((<any>this)._isSuggestionsPopoverOpen()) {
                        if (this.getSuggestionItems().length === 1) {
                            (<any>this).setSelectionItem(this.getSuggestionItems()[0], true);
                            return;
                        }
                    }
                    (<any>sap.m.Input.prototype).onsapenter.apply(this, arguments);
                },
                attachBrowserEvent(this: Input): Input {
                    // 重复注册则跳过
                    if (ibas.arrays.create((<any>this).aBindParameters).contain((c) => c.fnHandler === arguments[1])) {
                        return this;
                    }
                    return sap.m.Input.prototype.attachBrowserEvent.apply(this, arguments);
                },
                /** 初始化 */
                init(this: Input): void {
                    (<any>sap.m.Input.prototype).init.apply(this, arguments);
                    this.attachBrowserEvent("keydown", InputClearSelection);
                    this.attachBrowserEvent("paste", InputPasteTriggerSuggest);
                },
                exit(this: Input): void {
                    factories.detachValueHelpTrigger(this);
                    this.detachBrowserEvent("keydown", InputClearSelection);
                    this.detachBrowserEvent("paste", InputPasteTriggerSuggest);
                    (<any>sap.m.Input.prototype).exit.apply(this, arguments);
                },
                onpaste(this: Input, oEvent: any): void {
                    this.fireValuePaste({ data: typeof oEvent.originalEvent === "string" ? oEvent.originalEvent : oEvent.originalEvent.clipboardData.getData("text") });
                }
            });
            /**
             * 文本框：触发对象链接服务
             * @param event 事件
             */
            function InputValueLinkRequest(event: sap.ui.base.Event): void {
                let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                if (source instanceof RepositoryInput) {
                    let boCode: string = ibas.businessobjects.code(<any>source.getDataInfo()?.type);
                    if (!ibas.strings.isEmpty(boCode)) {
                        ibas.servicesManager.runLinkService({
                            boCode: boCode,
                            linkValue: event.getParameter("value")
                        });
                    }
                }
            }
            /**
             * 文本框：对象建议服务
             * @param event 事件
             */
            function InputSuggest(event: sap.ui.base.Event): void {
                const source = event.getSource();
                if (!(source instanceof RepositoryInput)) {
                    return;
                }
                const isCurrent = repositories.latestRequest(source);
                const value: string = event.getParameter("suggestValue");
                const autoSelected: boolean = event.getParameter("autoSelected");
                const dataInfo = source.getDataInfo();
                if (source.getShowSuggestion() !== true || !dataInfo || typeof value !== "string") {
                    return;
                }
                const inputValue = () => ((<any>source).getFocusDomRef() as HTMLInputElement)?.value ?? source.getValue();
                const originalValue = inputValue();
                const boRepository = source.getRepository();
                const textField = dataInfo.text || dataInfo.key;
                const configuredCriteria = source.getCriteria();
                const baseCriteria = configuredCriteria instanceof Function ? configuredCriteria(source) : configuredCriteria;
                const criteria = baseCriteria?.clone() ?? new ibas.Criteria();
                if (ibas.objects.isNull(criteria.noChilds)) {
                    criteria.noChilds = true;
                }
                if (!(criteria.result > 0)) {
                    const limit = Math.round(ibas.config.get(ibas.CONFIG_ITEM_CRITERIA_RESULT_COUNT, 30) / 3);
                    criteria.result = limit > 0 ? limit : 10;
                }
                if (criteria.conditions.length > 1) {
                    criteria.conditions.firstOrDefault().bracketOpen++;
                    criteria.conditions.lastOrDefault().bracketClose++;
                }
                let condition = criteria.conditions.create();
                condition.alias = dataInfo.key;
                condition.value = value;
                condition.operation = ibas.emConditionOperation.CONTAIN;
                if (dataInfo.key !== textField) {
                    condition.bracketOpen++;
                    condition = criteria.conditions.create();
                    condition.alias = textField;
                    condition.value = value;
                    condition.operation = ibas.emConditionOperation.CONTAIN;
                    condition.relationship = ibas.emConditionRelationship.OR;
                    condition.bracketClose++;
                }
                repository.fetch(boRepository, dataInfo, criteria, (items) => {
                    if (
                        !isCurrent() ||
                        inputValue() !== originalValue ||
                        source.getShowSuggestion() !== true ||
                        source.getRepository() !== boRepository ||
                        source.getDataInfo() !== dataInfo ||
                        source.getCriteria() !== configuredCriteria
                    ) {
                        return;
                    }
                    source.destroySuggestionItems();
                    if (items instanceof Error) {
                        return;
                    }
                    for (const item of items) {
                        source.addSuggestionItem(
                            new sap.ui.core.ListItem("", {
                                key: item.key,
                                text: item.key,
                                additionalText: dataInfo.key === textField ? undefined : item.text
                            })
                        );
                    }
                    if (autoSelected === true) {
                        const suggestions: sap.ui.core.Item[] = source.getSuggestionItems();
                        const selected = suggestions.length === 1 ? suggestions[0] : suggestions.find((item) => item.getKey() === value);
                        if (selected) {
                            source.setSelectedItem(selected);
                            (<any>source).fireSuggestionItemSelected({ selectedItem: selected });
                        }
                    }
                });
            }
            type ChoosingInput = RepositoryInput & { _pendingValueHelp?: () => boolean };
            function showInputText(input: Input, text: string): void {
                (<any>input).setProperty("value", text, true);
                (<any>input).updateDomValue(text);
                // 避免失焦时把程序回填的描述当作用户输入。
                (<any>input).setLastValue(text);
            }
            function inputItemText(item: sap.ui.core.Item): string {
                return (item instanceof sap.ui.core.ListItem && item.getAdditionalText()) || item.getText() || item.getKey();
            }
            function showInputDescription(input: RepositoryInput, value: string, text: string): void {
                showInputText(input, text);
                if (!ibas.strings.isEmpty(value)) {
                    input.setTooltip(ibas.strings.format("{0} - {1}", value, text));
                }
            }
            /** 点击建议、回车和 setSelectedItem 都经由此方法，先写入编码再由 UI5 派发事件。 */
            function setInputSelectionItem(this: Input, item: sap.ui.core.Item): Input {
                if (this instanceof RepositoryInput) {
                    delete (this as ChoosingInput)._pendingValueHelp;
                    repositories.latestRequest(this);
                }
                if (!(item instanceof sap.ui.core.Item)) {
                    (<any>sap.m.Input.prototype).setSelectionItem.apply(this, arguments);
                    if (this instanceof PropertyInput) {
                        this.setProperty("bindingValue", this.getSelectedKey());
                    }
                    return this;
                }
                const key = item.getKey();
                const changed = this.getBindingValue() !== key;
                const previousText = this.getLastValue();
                this.setProperty("bindingValue", key);
                if (this instanceof RepositoryInput) {
                    this.setTooltip(ibas.strings.format("{0} - {1}", key, inputItemText(item)));
                }
                (<any>sap.m.Input.prototype).setSelectionItem.apply(this, arguments);
                // UI5 按显示文本判断变化，同名不同编码时补发 change。
                if (changed && this.getBindingValue() === key && this.getLastValue() === previousText) {
                    this.fireChangeEvent(this.getValue());
                }
                return this;
            }
            /** 允许自由输入时，只有未选中建议项的文本才直接作为绑定值。 */
            function setInputValue(this: Input, value: string): Input {
                sap.m.Input.prototype.setValue.apply(this, arguments);
                if (this.getValueHelpOnly() === false && this.getSelectedItem() === null) {
                    if (this instanceof RepositoryInput && this.getBindingValue() !== value) {
                        repositories.latestRequest(this);
                        this.destroyTooltip();
                    }
                    this.setProperty("bindingValue", value);
                }
                return this;
            }
            /** 图标和颜色选择只在用户确认了新值时通知监听器。 */
            function applyChosenValue(input: Input, value: string): void {
                const previous = input.getBindingValue();
                input.setBindingValue(value);
                if (input.getBindingValue() !== previous) {
                    (<any>input).fireChangeEvent(input.getValue());
                }
            }
            /**
             * 业务仓库数据-输入框
             */
            Input.extend("sap.extension.m.RepositoryInput", {
                metadata: {
                    properties: {
                        /** 业务仓库 */
                        repository: { type: "any" },
                        /** 数据信息 */
                        dataInfo: { type: "any" },
                        /** 查询条件 */
                        criteria: { type: "any" },
                        /** 描述值 */
                        describeValue: { type: "boolean", defaultValue: true },
                        /** 值描述条件 */
                        describeCriteria: { type: "any" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取业务仓库实例
                 */
                getRepository(this: RepositoryInput): ibas.BORepositoryApplication {
                    return this.getProperty("repository");
                },
                /**
                 * 设置业务仓库
                 * @param value 业务仓库实例；业务仓库名称
                 */
                setRepository(this: RepositoryInput, value: ibas.BORepositoryApplication | string): RepositoryInput {
                    return this.setProperty("repository", repositories.repository(value));
                },
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: RepositoryInput): repository.IDataInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: RepositoryInput, value: repository.IDataInfo | any): RepositoryInput {
                    return this.setProperty("dataInfo", repositories.dataInfo(value));
                },
                /**
                 * 获取查询
                 */
                getCriteria(this: RepositoryInput): ibas.ICriteria {
                    return this.getProperty("criteria");
                },
                /**
                 * 设置查询
                 * @param value 查询
                 */
                setCriteria(this: RepositoryInput, value: ibas.ICriteria | ibas.ICondition[] | Function): RepositoryInput {
                    if (value instanceof Function) {
                        return this.setProperty("criteria", value);
                    } else {
                        return this.setProperty("criteria", repositories.criteria(value));
                    }
                },
                /**
                 * 设置值
                 * @param value 值
                 */
                setSelectedKey(this: RepositoryInput, value: string): RepositoryInput {
                    return this.setBindingValue(value);
                },
                init(this: RepositoryInput): void {
                    (<any>Input.prototype).init.apply(this, arguments);
                    // 自定义选择框可能直接更新业务对象。只跟踪本控件、本条记录的一次回填。
                    this.attachValueHelpRequest(undefined, function (this: ChoosingInput): void {
                        const binding = this.getBinding("bindingValue");
                        const context = binding?.getContext();
                        const record = () => (context ? context.getObject() : binding?.getModel().getProperty("/"));
                        const data = record();
                        this._pendingValueHelp = () => this.getBinding("bindingValue") === binding && binding?.getContext() === context && record() === data;
                    });
                    this.attachLiveChange(undefined, function (this: ChoosingInput): void {
                        delete this._pendingValueHelp;
                        repositories.latestRequest(this);
                    });
                },
                onfocusin(this: ChoosingInput): void {
                    (<any>Input.prototype).onfocusin.apply(this, arguments);
                    // 弹窗取消或选回原值时没有模型变化，焦点返回后结束本次选择。
                    const pending = this._pendingValueHelp;
                    if (pending) {
                        Promise.resolve().then(() => {
                            if (this._pendingValueHelp === pending) {
                                delete this._pendingValueHelp;
                            }
                        });
                    }
                },
                setSelectionItem: setInputSelectionItem,
                setSelectedItem(this: RepositoryInput, value: sap.ui.core.Item): RepositoryInput {
                    sap.m.Input.prototype.setSelectedItem.apply(this, arguments);
                    if (!value) {
                        this.destroyTooltip();
                    }
                    return this;
                },
                setValue: setInputValue,
                /**
                 * 设置选中值
                 * @param value 值
                 */
                setBindingValue(this: RepositoryInput, value: string): RepositoryInput {
                    const input = this as ChoosingInput;
                    const fromValueHelp = input._pendingValueHelp;
                    delete input._pendingValueHelp;
                    if (this.getDescribeValue() === true) {
                        const bindingKey: string = this.validateProperty("bindingValue", value);
                        const changed = this.getBindingValue() !== bindingKey;
                        if (changed || this.getSelectedKey() !== bindingKey) {
                            repositories.latestRequest(this);
                            this.setProperty("selectedKey", value);
                            this.setProperty("bindingValue", value);
                            this.destroyTooltip();
                            const item = ibas.strings.isEmpty(bindingKey) ? null : this.getSuggestionItemByKey(bindingKey);
                            (<any>this).setAssociation("selectedItem", item ?? null, true);
                            showInputDescription(this, bindingKey, item ? inputItemText(item) : (bindingKey ?? ""));
                            const dataInfo = this.getDataInfo();
                            // 回填不再经过 setSelectedItem，等最终显示值确定后再通知一次。清空由输入框自身处理。
                            if (!ibas.strings.isEmpty(bindingKey)) {
                                if (!item && dataInfo?.text && dataInfo.key !== dataInfo.text) {
                                    this.describeValue.call(this, value, changed ? fromValueHelp : undefined);
                                } else if (changed && fromValueHelp?.()) {
                                    this.fireChangeEvent(this.getValue());
                                }
                            }
                        }
                        if (this.getShowValueLink() === true) {
                            let icons: any = this.getAggregation("_beginIcon", null);
                            if (!ibas.objects.isNull(icons)) {
                                if (ibas.strings.isEmpty(bindingKey)) {
                                    for (let item of ibas.arrays.create(icons)) {
                                        if (item instanceof sap.ui.core.Icon) {
                                            item.setVisible(false);
                                        }
                                    }
                                } else {
                                    for (let item of ibas.arrays.create(icons)) {
                                        if (item instanceof sap.ui.core.Icon) {
                                            item.setVisible(true);
                                        }
                                    }
                                }
                            }
                        }
                    } else {
                        const previous = this.getBindingValue();
                        Input.prototype.setBindingValue.apply(this, arguments);
                        if (this.getSelectedKey() !== this.getBindingValue()) {
                            (<any>this).setAssociation("selectedItem", null, true);
                            this.setProperty("selectedKey", this.getBindingValue());
                            this.destroyTooltip();
                        }
                        if (fromValueHelp?.() && previous !== this.getBindingValue() && this.getBindingValue()) {
                            this.fireChangeEvent(this.getValue());
                        }
                    }
                    return this;
                },
                describeValue(this: RepositoryInput, value: string, fromValueHelp?: () => boolean): void {
                    const isCurrent = repositories.latestRequest(this);
                    // 模型传入的数字和 UI5 实际保存的属性值可能类型不同。
                    const bindingKey = this.getBindingValue();
                    const dataInfo = this.getDataInfo();
                    if (!dataInfo) {
                        return;
                    }
                    const boRepository = this.getRepository();
                    const configuredCriteria = this.getDescribeCriteria();
                    let criteria: ibas.ICriteria = configuredCriteria instanceof Function ? configuredCriteria(value) : undefined;
                    if (!(criteria instanceof ibas.Criteria)) {
                        criteria = new ibas.Criteria();
                        criteria.noChilds = true;
                        for (const key of bindingKey.split(ibas.DATA_SEPARATOR)) {
                            if (ibas.strings.isEmpty(key)) {
                                continue;
                            }
                            const condition = criteria.conditions.create();
                            condition.alias = dataInfo.key;
                            condition.value = key;
                            if (criteria.conditions.length > 1) {
                                condition.relationship = ibas.emConditionRelationship.OR;
                            }
                        }
                    }
                    if (criteria.conditions.length === 0) {
                        if (fromValueHelp?.()) {
                            this.fireChangeEvent(bindingKey);
                        }
                        return;
                    }
                    repository.batchFetch(boRepository, dataInfo, criteria, (values) => {
                        if (
                            !isCurrent() ||
                            this.getBindingValue() !== bindingKey ||
                            this.getRepository() !== boRepository ||
                            this.getDataInfo() !== dataInfo ||
                            this.getDescribeCriteria() !== configuredCriteria
                        ) {
                            return;
                        }
                        if (values instanceof Error) {
                            ibas.logger.log(values);
                        } else {
                            const text = values.map((item) => item.text || item.key).join(ibas.DATA_SEPARATOR + " ");
                            showInputDescription(this, bindingKey, text || bindingKey);
                        }
                        if (fromValueHelp?.()) {
                            this.fireChangeEvent(this.getValue());
                        }
                    });
                },
                applySettings(this: RepositoryInput, mSettings: any, oScope?: any): RepositoryInput {
                    if (!mSettings) {
                        mSettings = {};
                    }
                    if (mSettings?.dataInfo?.type) {
                        if (ibas.objects.isNull(mSettings?.showValueLink)) {
                            mSettings.showValueLink = repositories.hasViewService(mSettings.dataInfo.type);
                        }
                    }
                    if (mSettings?.valueLinkRequest === undefined) {
                        mSettings.valueLinkRequest = InputValueLinkRequest;
                    }
                    if (mSettings?.showSuggestion === undefined) {
                        if (mSettings?.suggestionItems?.length > 0) {
                            mSettings.showSuggestion = true;
                        }
                    }
                    if (mSettings?.showSuggestion === true && mSettings?.dataInfo?.type) {
                        if (mSettings?.suggest === undefined) {
                            mSettings.suggest = InputSuggest;
                        }
                    }
                    if (mSettings.textFormatter === undefined && mSettings.textFormatMode === undefined && mSettings.describeValue !== false) {
                        mSettings.textFormatter = inputItemText;
                    }
                    (<any>Input.prototype).applySettings.apply(this, arguments);
                    // 对象仓库建议
                    if (this.getShowSuggestion() === true && this.getRepository() && this.getDataInfo()) {
                        this.setValueHelpOnly(false);
                        this.setFilterSuggests(false);
                        this.setAutocomplete(false);
                        // 建议框大小
                        this.setMaxSuggestionWidth("auto");
                        /*
                        this.setFilterFunction(function (sTerm: any, oItem: any): void {
                            return oItem.getText().match(new RegExp(sTerm, "i")) || oItem.getKey().match(new RegExp(sTerm, "i"));
                        });
                        */
                    }
                    return this;
                },
                itemConditions(this: RepositoryInput, item: sap.ui.core.Item | sap.ui.core.ListItem): ibas.ICondition[] {
                    let conditions: ibas.IList<ibas.ICondition> = new ibas.ArrayList<ibas.ICondition>();
                    let dataInfo: repository.IDataInfo = this.getDataInfo();
                    if (ibas.objects.isNull(dataInfo)) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", "dataInfo"));
                    }
                    if (this.indexOfSuggestionItem(item) < 0) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", "item"));
                    }
                    let condition: ibas.ICondition = new ibas.Condition();
                    condition.alias = dataInfo.key;
                    condition.value = item.getKey();
                    conditions.add(condition);
                    if (dataInfo.key !== dataInfo.text && item instanceof sap.ui.core.ListItem) {
                        if (!ibas.strings.isEmpty(item.getAdditionalText())) {
                            condition = new ibas.Condition();
                            condition.alias = dataInfo.text;
                            condition.value = item.getAdditionalText();
                            conditions.add(condition);
                        }
                    }
                    if (conditions.length > 1) {
                        conditions.firstOrDefault().bracketOpen++;
                        conditions.lastOrDefault().bracketClose++;
                    }
                    return conditions;
                }
            });
            /**
             * 文本框：选择对象服务
             * @param event 事件
             */
            function InputValueHelpRequest(event: sap.ui.base.Event): void {
                let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                if (source instanceof SelectionInput) {
                    let boCode: string,
                        dataInfo: any = source.getDataInfo();
                    if (typeof dataInfo.type === "function") {
                        boCode = dataInfo.type.BUSINESS_OBJECT_CODE;
                    } else if (typeof dataInfo.type === "object") {
                        boCode = ibas.objects.typeOf(dataInfo.type).BUSINESS_OBJECT_CODE;
                    } else if (typeof dataInfo.type === "string") {
                        boCode = ibas.config.applyVariables(dataInfo.type);
                    }
                    if (ibas.strings.isEmpty(boCode)) {
                        throw new Error(ibas.i18n.prop("sys_invalid_parameter", "boCode"));
                    }
                    let criteria: any = source.getCriteria();
                    if (criteria instanceof Function) {
                        criteria = criteria(source);
                    }
                    ibas.servicesManager.runChooseService<any>({
                        boCode: boCode,
                        chooseType: source.getChooseType(),
                        criteria: criteria,
                        onCompleted: (selecteds: ibas.IList<any>) => {
                            let keyProperty: string = source.getDataInfo().key;
                            let textProperty: string = source.getDataInfo().text;
                            let keyBudilder: ibas.StringBuilder = new ibas.StringBuilder();
                            keyBudilder.map(null, "");
                            keyBudilder.map(undefined, "");
                            let textBudilder: ibas.StringBuilder = new ibas.StringBuilder();
                            textBudilder.map(null, "");
                            textBudilder.map(undefined, "");
                            for (let item of selecteds) {
                                if (keyBudilder.length > 0) {
                                    keyBudilder.append(ibas.DATA_SEPARATOR);
                                }
                                if (textBudilder.length > 0) {
                                    textBudilder.append(ibas.DATA_SEPARATOR);
                                    textBudilder.append(" ");
                                }
                                keyBudilder.append(item[keyProperty]);
                                textBudilder.append(item[textProperty]);
                            }
                            let item: sap.ui.core.ListItem = new sap.ui.core.ListItem("", {
                                key: keyBudilder.toString(),
                                text: textBudilder.toString()
                            });
                            source.setSelectedItem(item);
                            source.updateDomValue(item.getText());
                            source.fireAfterSelection({ selecteds: selecteds });
                        }
                    });
                }
            }
            /**
             * 业务仓库数据-选择输入框
             */
            RepositoryInput.extend("sap.extension.m.SelectionInput", {
                metadata: {
                    properties: {
                        /** 选择方式 */
                        chooseType: { type: "int", defaultValue: ibas.emChooseType.SINGLE }
                    },
                    events: {
                        afterSelection: {
                            parameters: {
                                selecteds: {
                                    type: "array"
                                }
                            }
                        }
                    }
                },
                renderer: {},
                /**
                 * 获取选择类型
                 */
                getChooseType(this: SelectionInput): ibas.emChooseType {
                    return this.getProperty("chooseType");
                },
                /**
                 * 设置选择类型
                 * @param value 选择类型
                 */
                setChooseType(this: SelectionInput, value: ibas.emChooseType): SelectionInput {
                    return this.setProperty("chooseType", value);
                },
                applySettings(this: SelectionInput, mSettings: any, oScope?: any): SelectionInput {
                    if (!mSettings) {
                        mSettings = {};
                    }
                    if (mSettings?.chooseType === ibas.emChooseType.MULTIPLE) {
                        mSettings.showValueLink = false;
                    }
                    if (mSettings?.valueHelpRequest === undefined) {
                        mSettings.valueHelpRequest = InputValueHelpRequest;
                    }
                    return (<any>RepositoryInput.prototype).applySettings.apply(this, arguments);
                }
            });
            /**
             * 超级文本框
             */
            sap.m.TextArea.extend("sap.extension.m.TextArea", {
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
                getBindingValue(this: TextArea): string {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: TextArea, value: string): TextArea {
                    sap.m.TextArea.prototype.setValue.apply(this, arguments);
                    this.setProperty("bindingValue", value);
                    return this;
                },
                /**
                 * 设置值
                 * @param value 值
                 */
                setValue(this: TextArea, value: string): TextArea {
                    return this.setBindingValue(value);
                },
                /** 重写绑定 */
                bindProperty(this: TextArea, sName: string, oBindingInfo: any): TextArea {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.TextArea.prototype.bindProperty.apply(this, arguments);
                    return this;
                }
            });
            type ConfiguredUserInput = UserInput & { _hasExplicitKey?: boolean };

            function configureUserInput(input: ConfiguredUserInput, bindingType: any): void {
                const dataInfo = input.getDataInfo();
                const lookupByEntry = input.getChooseType() === ibas.emChooseType.MULTIPLE || bindingType instanceof data.Numeric;
                const key = input._hasExplicitKey ? dataInfo?.key : lookupByEntry ? "DocEntry" : "Code";
                if (dataInfo?.type && dataInfo.key === key && dataInfo.text) {
                    return;
                }
                RepositoryInput.prototype.setDataInfo.call(input, {
                    type: dataInfo?.type ?? ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_SYS_USER")),
                    key,
                    text: dataInfo?.text || "Name",
                    note: dataInfo?.note
                });
            }
            /**
             * 用户数据-输入框
             */
            SelectionInput.extend("sap.extension.m.UserInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                /** 重构设置 */
                applySettings(this: UserInput, mSettings: any, oScope?: any): UserInput {
                    SelectionInput.prototype.applySettings.apply(this, arguments);
                    let boRepository: ibas.BORepositoryApplication = this.getRepository();
                    if (ibas.objects.isNull(boRepository)) {
                        boRepository = variables.get(UserInput, "repository");
                        if (ibas.objects.isNull(boRepository)) {
                            boRepository = ibas.boFactory.create("BORepositoryInitialFantasy");
                            variables.set(boRepository, UserInput, "repository");
                        }
                        this.setRepository(boRepository);
                    }
                    let criteria: ibas.ICriteria | ibas.ICondition[] | Function = this.getCriteria();
                    if (ibas.objects.isNull(criteria)) {
                        criteria = variables.get(UserInput, "criteria");
                        if (ibas.objects.isNull(criteria)) {
                            criteria = [new ibas.Condition("Activated", ibas.emConditionOperation.EQUAL, ibas.emYesNo.YES.toString())];
                            variables.set(criteria, UserInput, "criteria");
                        }
                        this.setCriteria(criteria);
                    }
                    if (ibas.objects.isNull(mSettings?.showValueLink)) {
                        this.setShowValueLink(true);
                    }
                    return this;
                },
                setDataInfo(this: UserInput, value: repository.IDataInfo | any): UserInput {
                    (this as ConfiguredUserInput)._hasExplicitKey = !ibas.strings.isEmpty(value?.key);
                    RepositoryInput.prototype.setDataInfo.call(this, value);
                    const bindingInfo: any = (<any>this).getBindingInfo("bindingValue");
                    if (bindingInfo) {
                        configureUserInput(this, bindingInfo.type);
                    }
                    return this;
                },
                /** 重写绑定 */
                bindProperty(this: UserInput, sName: string, oBindingInfo: any): UserInput {
                    if (sName === "bindingValue" && oBindingInfo) {
                        configureUserInput(this, oBindingInfo.type);
                    }
                    SelectionInput.prototype.bindProperty.apply(this, arguments);
                    return this;
                }
            });
            /**
             * 组织数据-输入框
             */
            SelectionInput.extend("sap.extension.m.OrganizationInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                /** 重构设置 */
                applySettings(this: OrganizationInput, mSettings: any, oScope?: any): OrganizationInput {
                    SelectionInput.prototype.applySettings.apply(this, arguments);
                    let boRepository: ibas.BORepositoryApplication = this.getRepository();
                    if (ibas.objects.isNull(boRepository)) {
                        boRepository = variables.get(OrganizationInput, "repository");
                        if (ibas.objects.isNull(boRepository)) {
                            boRepository = ibas.boFactory.create("BORepositoryInitialFantasy");
                            variables.set(boRepository, OrganizationInput, "repository");
                        }
                        this.setRepository(boRepository);
                    }
                    let dataInfo: repository.IDataInfo = this.getDataInfo();
                    if (ibas.objects.isNull(dataInfo)) {
                        dataInfo = variables.get(OrganizationInput, "dataInfo");
                        if (ibas.objects.isNull(dataInfo)) {
                            dataInfo = {
                                type: ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_SYS_ORGANIZATION")),
                                key: "Code",
                                text: "Name"
                            };
                            variables.set(dataInfo, OrganizationInput, "dataInfo");
                        }
                        this.setDataInfo(dataInfo);
                    } else {
                        if (!dataInfo.type) {
                            dataInfo.type = ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_SYS_ORGANIZATION"));
                        } else if (!dataInfo.key) {
                            dataInfo.key = "Code";
                        } else if (!dataInfo.text) {
                            dataInfo.text = "Name";
                        }
                    }
                    let criteria: ibas.ICriteria | ibas.ICondition[] | Function = this.getCriteria();
                    if (ibas.objects.isNull(criteria)) {
                        criteria = variables.get(OrganizationInput, "criteria");
                        if (ibas.objects.isNull(criteria)) {
                            criteria = [new ibas.Condition("Activated", ibas.emConditionOperation.EQUAL, ibas.emYesNo.YES.toString())];
                            variables.set(criteria, OrganizationInput, "criteria");
                        }
                        this.setCriteria(criteria);
                    }
                    if (ibas.objects.isNull(mSettings?.showValueLink)) {
                        this.setShowValueLink(true);
                    }
                    return this;
                }
            });
            /**
             * 角色数据-输入框
             */
            OrganizationInput.extend("sap.extension.m.RoleInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                /** 重构设置 */
                applySettings(this: RoleInput): RoleInput {
                    // todo:角色非组织实现时
                    (<any>OrganizationInput.prototype).applySettings.apply(this, arguments);
                    return this;
                }
            });
            /**
             * 业务对象数据-输入框
             */
            SelectionInput.extend("sap.extension.m.BusinessObjectInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                /** 重构设置 */
                applySettings(this: BusinessObjectInput): BusinessObjectInput {
                    SelectionInput.prototype.applySettings.apply(this, arguments);
                    let boRepository: ibas.BORepositoryApplication = this.getRepository();
                    if (ibas.objects.isNull(boRepository)) {
                        boRepository = variables.get(BusinessObjectInput, "repository");
                        if (ibas.objects.isNull(boRepository)) {
                            boRepository = ibas.boFactory.create("BORepositoryInitialFantasy");
                            variables.set(boRepository, BusinessObjectInput, "repository");
                        }
                        this.setRepository(boRepository);
                    }
                    let dataInfo: repository.IDataInfo = this.getDataInfo();
                    if (ibas.objects.isNull(dataInfo)) {
                        dataInfo = variables.get(BusinessObjectInput, "dataInfo");
                        if (ibas.objects.isNull(dataInfo)) {
                            dataInfo = {
                                type: ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_SYS_BOINFO")),
                                key: "Code",
                                text: "Description"
                            };
                            variables.set(dataInfo, BusinessObjectInput, "dataInfo");
                        }
                        this.setDataInfo(dataInfo);
                    } else {
                        if (!dataInfo.type) {
                            dataInfo.type = ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_SYS_BOINFO"));
                        } else if (!dataInfo.key) {
                            dataInfo.key = "Code";
                        } else if (!dataInfo.text) {
                            dataInfo.text = "Description";
                        }
                    }
                    return this;
                }
            });
            /**
             * 图标-输入框
             */
            Input.extend("sap.extension.m.IconInput", {
                metadata: {
                    properties: {
                        /** 显示选择钮 */
                        showValueHelp: { type: "boolean", defaultValue: true }
                    },
                    aggregations: {},
                    events: {}
                },
                renderer: {},
                /** 初始化 */
                init(this: IconInput): void {
                    // 调用基类构造
                    (<any>Input.prototype).init.apply(this, arguments);
                    // 自身事件监听
                    this.attachValueHelpRequest(null, function (event: sap.ui.base.Event): void {
                        let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                        if (source instanceof IconInput) {
                            let selectDialog: sap.m.SelectDialog = new sap.m.SelectDialog("", {
                                title: ibas.i18n.prop("openui5_please_select_icon"),
                                items: {
                                    path: "/",
                                    template: new sap.m.StandardListItem("", {
                                        title: {
                                            path: "name"
                                        },
                                        icon: {
                                            path: "name"
                                        }
                                    })
                                },
                                search: function (event: sap.ui.base.Event): void {
                                    let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                                    if (source instanceof sap.m.SelectDialog) {
                                        let oBinding: any = source.getBinding("items");
                                        if (oBinding instanceof sap.ui.model.json.JSONListBinding) {
                                            let value: string = event.getParameter("value");
                                            oBinding.filter([new sap.ui.model.Filter("name", sap.ui.model.FilterOperator.Contains, value)]);
                                        }
                                    }
                                },
                                confirm(event: sap.ui.base.Event): void {
                                    let value: string = event.getParameter("selectedItem").getTitle();
                                    applyChosenValue(source, value);
                                    setTimeout(() => {
                                        selectDialog.destroy();
                                        selectDialog = undefined;
                                    }, 5);
                                },
                                cancel(): void {
                                    setTimeout(() => {
                                        selectDialog.destroy();
                                        selectDialog = undefined;
                                    }, 5);
                                }
                            });
                            let icons: ibas.ArrayList<{ name: string }> = new ibas.ArrayList<{ name: string }>();
                            for (let item of sap.ui.core.IconPool.getIconNames(undefined)) {
                                icons.add({
                                    name: ibas.strings.format("sap-icon://{0}", item)
                                });
                            }
                            selectDialog.setModel(new sap.ui.model.json.JSONModel(icons));
                            selectDialog.open(undefined);
                        }
                    });
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: Input, value: string): IconInput {
                    Input.prototype.setBindingValue.apply(this, arguments);
                    if (ibas.strings.isWith(value, "sap-icon://", undefined)) {
                        let icon: any = this.getAggregation("_beginIcon", undefined);
                        if (icon instanceof Array && icon.length > 0) {
                            icon = icon[0];
                            if (icon instanceof sap.ui.core.Icon) {
                                icon.setSrc(value);
                            }
                        } else {
                            icon = this.addBeginIcon(value);
                        }
                    }
                    return this;
                }
            });
            /**
             * 图标-输入框
             */
            Input.extend("sap.extension.m.ColorInput", {
                metadata: {
                    properties: {
                        /** 显示选择钮 */
                        showValueHelp: { type: "boolean", defaultValue: true },
                        /** 可输入 */
                        valueHelpOnly: { type: "boolean", defaultValue: true }
                    },
                    aggregations: {},
                    events: {}
                },
                renderer: {},
                /** 初始化 */
                init(this: ColorInput): void {
                    // 调用基类构造
                    (<any>Input.prototype).init.apply(this, arguments);
                    // 自身事件监听
                    this.attachValueHelpRequest(null, function (event: sap.ui.base.Event): void {
                        let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                        if (source instanceof ColorInput) {
                            let dialog: sap.m.ColorPalettePopover = new sap.m.ColorPalettePopover("", {
                                displayMode: sap.ui.unified.ColorPickerDisplayMode.Simplified,
                                defaultColor: source.getBindingValue(),
                                colorSelect(this: sap.m.ColorPalettePopover, event: sap.ui.base.Event): void {
                                    let value: string = event.getParameter("value");
                                    let palette: any = sap.ui.getCore().byId(this.getId() + "-palette");
                                    if (palette instanceof sap.m.ColorPalette) {
                                        if (ibas.strings.isWith(value, "#", undefined)) {
                                            value = value;
                                        } else if (ibas.strings.isWith(value, "rgb(", ")")) {
                                            value = (<any>palette)?._oMoreColorsDialog?._oColorPicker?.Color?.hex;
                                        } else {
                                            value = (<any>palette)._ColorsHelper.NAME_COLORS_TO_RGB_MAP[value]?.toLocaleLowerCase();
                                        }
                                    }
                                    applyChosenValue(source, value);
                                }
                            });
                            dialog.openBy(source);
                        }
                    });
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: Input, value: string): ColorInput {
                    Input.prototype.setBindingValue.apply(this, arguments);
                    let icon: any = this.getAggregation("_beginIcon", undefined);
                    if (icon instanceof Array && icon.length > 0) {
                        icon = icon[0];
                        if (icon instanceof sap.ui.core.Icon) {
                            icon.setBackgroundColor(value);
                        }
                    } else {
                        icon = this.addBeginIcon("sap-icon://marquee");
                        icon.setBackgroundColor(value);
                    }
                    return this;
                }
            });
            function initializeUserDefault(this: Input, _event: sap.ui.base.Event, variable: string): void {
                const binding = getDefaultBinding(this);
                if (binding) {
                    const value = ibas.variablesManager.getValue(variable);
                    if (!ibas.strings.isEmpty(value)) {
                        binding.setValue(value);
                    }
                }
            }

            /**
             * 数据所有者-输入框
             */
            UserInput.extend("sap.extension.m.DataOwnerInput", {
                metadata: {
                    properties: {
                        /** 用户组织 */
                        organization: { type: "string" }
                    },
                    events: {}
                },
                renderer: {},
                init(this: DataOwnerInput): void {
                    (<any>UserInput.prototype).init.apply(this, arguments);
                    this.attachModelContextChange(ibas.VARIABLE_NAME_USER_ID, initializeUserDefault);
                    this.attachAfterSelection(undefined, function (event: sap.ui.base.Event): void {
                        let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                        if (source instanceof DataOwnerInput) {
                            let selecteds: any = event.getParameter("selecteds");
                            if (selecteds instanceof Array) {
                                for (let selected of selecteds) {
                                    source.setOrganization(ibas.objects.propertyValue(selected, "Organization"));
                                }
                            }
                        }
                    });
                }
            });
            /**
             * 数据所属组织-输入框
             */
            OrganizationInput.extend("sap.extension.m.DataOrganizationInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                init(this: DataOrganizationInput): void {
                    (<any>OrganizationInput.prototype).init.apply(this, arguments);
                    this.attachModelContextChange(ibas.VARIABLE_NAME_USER_BELONG, initializeUserDefault);
                }
            });

            function defaultPropertyItem(input: PropertyInput): sap.ui.core.Item {
                return input.getSuggestionItems().find((item) => item instanceof SelectItem && item.getDefault() && item.getEnabled());
            }
            function initializePropertyDefault(this: PropertyInput): void {
                if (this.getBindingValue() || this.getValue() || this.isBound("value")) {
                    return;
                }
                const name = this.isBound("bindingValue") ? "bindingValue" : "selectedKey";
                if (this.isBound(name) && !getDefaultBinding(this, name)) {
                    return;
                }
                const item = defaultPropertyItem(this);
                if (item) {
                    this.setBindingValue(item.getKey());
                }
            }
            function syncPropertyInput(input: PropertyInput): void {
                const key = input.getBindingValue();
                const item = key ? input.getSuggestionItemByKey(key) : null;
                (<any>input).setAssociation("selectedItem", item ?? null, true);
                (<any>input).setProperty("selectedKey", key, true);
                showInputText(input, item?.getText() || key || "");
            }
            /**
             * 对象属性可选值-输入框
             */
            Input.extend("sap.extension.m.PropertyInput", {
                metadata: {
                    properties: {
                        /** 对象数据信息 */
                        dataInfo: { type: "any" },
                        /** 属性名称 */
                        propertyName: { type: "string" },
                        /** 仅值选择，不可输入 */
                        valueHelpOnly: { type: "boolean", defaultValue: false }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: PropertyInput): { code: string; name?: string } | string {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: PropertyInput, value: { code: string; name?: string } | string): PropertyInput {
                    return this.setProperty("dataInfo", value);
                },
                /**
                 * 获取属性名称
                 */
                getPropertyName(this: PropertyInput): string {
                    return this.getProperty("propertyName");
                },
                /**
                 * 设置属性名称
                 * @param value 属性名称
                 */
                setPropertyName(this: PropertyInput, value: string): PropertyInput {
                    return this.setProperty("propertyName", value);
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: PropertyInput, value: string): PropertyInput {
                    this.setProperty("bindingValue", value);
                    syncPropertyInput(this);
                    return this;
                },
                setSelectedKey(this: PropertyInput, value: string): PropertyInput {
                    return this.setBindingValue(value);
                },
                setSelectionItem: setInputSelectionItem,
                /**
                 * 设置值
                 * @param value 值
                 */
                setValue(this: Input, value: string): Input {
                    if (this.getSuggestionItems().length > 0) {
                        return setInputValue.apply(this, arguments);
                    }
                    return this.setBindingValue(value);
                },
                /** 重构设置 */
                applySettings(this: PropertyInput, mSettings: any, oScope?: any): PropertyInput {
                    if (mSettings) {
                        if (!mSettings.valueHelpIconSrc) {
                            mSettings.valueHelpIconSrc = "sap-icon://slim-arrow-down";
                        }
                        if (!mSettings.valueHelpRequest) {
                            mSettings.valueHelpRequest = (event: sap.ui.base.Event) => {
                                let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                                if (source instanceof Input) {
                                    source.showItems(null);
                                }
                            };
                        }
                    }
                    Input.prototype.applySettings.apply(this, arguments);
                    if (this.getSuggestionItems().length === 0) {
                        this.loadItems();
                    }
                    return this;
                },
                /**
                 * 加载可选值
                 */
                loadItems(this: PropertyInput): PropertyInput {
                    const isCurrent = repositories.latestRequest(this);
                    const dataInfo = this.getDataInfo();
                    const configuredProperty = this.getPropertyName();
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
                    let propertyName: string = configuredProperty;
                    if (ibas.strings.isEmpty(propertyName)) {
                        // 未设置属性则使用绑定的
                        propertyName = this.getBindingPath("bindingValue");
                    }
                    if (ibas.strings.isEmpty(propertyName)) {
                        return this;
                    }
                    this.destroySuggestionItems();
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
                                (!configuredProperty && this.getBindingPath("bindingValue") !== propertyName)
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
                                                    this.addSuggestionItem(
                                                        new SelectItem("", {
                                                            key: item.value,
                                                            text: ibas.strings.isEmpty(item.description) ? item.value : item.description,
                                                            default: item.default
                                                        })
                                                    );
                                                }
                                            }
                                            break;
                                        }
                                    }
                                    this.setShowValueHelp(this.getSuggestionItems().length > 0);
                                    if (this.getValue() === this.getLastValue() && !this.isBound("value")) {
                                        if (this.getBindingValue()) {
                                            syncPropertyInput(this);
                                        } else {
                                            initializePropertyDefault.call(this);
                                        }
                                    }
                                    return;
                                }
                            } catch (error) {
                                ibas.logger.log(error);
                            }
                        }
                    });
                    return this;
                },
                /**
                 * 重写此方法，保证建议弹出
                 */
                getShowSuggestion(this: PropertyInput): boolean {
                    if (this.getSuggestionItems().length > 0) {
                        if (this.getShowValueHelp()) {
                            return true;
                        }
                    }
                    return Input.prototype.getShowSuggestion.apply(this, arguments);
                },
                init(this: Input): void {
                    (<any>Input.prototype).init.apply(this, arguments);
                    this.attachModelContextChange(undefined, initializePropertyDefault);
                }
            });
            /**
             * 分支-输入框
             */
            SelectionInput.extend("sap.extension.m.BranchInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                /** 重构设置 */
                applySettings(this: BranchInput, mSettings: any, oScope?: any): BranchInput {
                    SelectionInput.prototype.applySettings.apply(this, arguments);
                    let boRepository: ibas.BORepositoryApplication = this.getRepository();
                    if (ibas.objects.isNull(boRepository)) {
                        boRepository = variables.get(BranchInput, "repository");
                        if (ibas.objects.isNull(boRepository)) {
                            boRepository = ibas.boFactory.create("BORepositoryAccounting");
                            variables.set(boRepository, BranchInput, "repository");
                        }
                        this.setRepository(boRepository);
                    }
                    let dataInfo: repository.IDataInfo = this.getDataInfo();
                    if (ibas.objects.isNull(dataInfo)) {
                        dataInfo = variables.get(BranchInput, "dataInfo");
                        if (ibas.objects.isNull(dataInfo)) {
                            dataInfo = {
                                type: ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_AC_BRANCH")),
                                key: "Code",
                                text: "Name"
                            };
                            variables.set(dataInfo, BranchInput, "dataInfo");
                        }
                        this.setDataInfo(dataInfo);
                    } else {
                        if (!dataInfo.type) {
                            dataInfo.type = ibas.boFactory.classOf(ibas.config.applyVariables("${Company}_AC_BRANCH"));
                        } else if (!dataInfo.key) {
                            dataInfo.key = "Code";
                        } else if (!dataInfo.text) {
                            dataInfo.text = "Name";
                        }
                    }
                    let criteria: ibas.ICriteria | ibas.ICondition[] | Function = this.getCriteria();
                    if (ibas.objects.isNull(criteria)) {
                        criteria = variables.get(BranchInput, "criteria");
                        if (ibas.objects.isNull(criteria)) {
                            criteria = [new ibas.Condition("Activated", ibas.emConditionOperation.EQUAL, ibas.emYesNo.YES.toString())];
                            variables.set(criteria, BranchInput, "criteria");
                        }
                        this.setCriteria(criteria);
                    }
                    if (ibas.objects.isNull(mSettings?.showValueLink)) {
                        this.setShowValueLink(true);
                    }
                    return this;
                }
            });
            /**
             * 数据分支-输入框
             */
            BranchInput.extend("sap.extension.m.DataBranchInput", {
                metadata: {
                    properties: {},
                    events: {}
                },
                renderer: {},
                init(this: DataBranchInput): void {
                    (<any>BranchInput.prototype).init.apply(this, arguments);
                    this.attachModelContextChange(ibas.VARIABLE_NAME_USER_BRANCH, initializeUserDefault);
                }
            });
        }
    }
}
