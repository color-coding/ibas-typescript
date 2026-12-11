/**
 * @license
 * Copyright Color-Coding Studio. All Rights Reserved.
 *
 * Use of this source code is governed by an Apache License, Version 2.0
 * that can be found in the LICENSE file at http://www.apache.org/licenses/LICENSE-2.0
 */
namespace sap {
    export namespace extension {
        export namespace table {
            const ROW_SELECTION: unique symbol = Symbol("rowSelection");
            type RowSelection = { binding: sap.ui.model.Binding; rows: { index: number; path: string; data: any }[] };
            type SelectionTable = (Table | TreeTable) & { _autoSelectionPlugin?: sap.ui.table.plugins.MultiSelectionPlugin };

            function captureRowSelection(table: SelectionTable): RowSelection | undefined {
                const binding = table.getBinding("rows");
                if (!(binding?.getModel() instanceof sap.ui.model.json.JSONModel)) {
                    return undefined;
                }
                const rows = table.getSelectedIndices().map((index: number) => {
                    const context = table.getContextByIndex(index);
                    return { index, path: context?.getPath(), data: context?.getObject() };
                });
                return { binding, rows };
            }

            function matchesSelectedRow(table: SelectionTable, row: RowSelection["rows"][number]): boolean {
                const context = table.getContextByIndex(row.index);
                return !!context && context.getPath() === row.path && context.getObject() === row.data;
            }

            function canSelectByCell(table: Table | TreeTable, ctrlKey: boolean): boolean {
                const chooseType = table.getChooseType();
                const behavior = table.getSelectionBehavior();
                return (
                    (chooseType === ibas.emChooseType.MULTIPLE || (ctrlKey && chooseType === ibas.emChooseType.SINGLE)) &&
                    (behavior === sap.ui.table.SelectionBehavior.Row || (ctrlKey && behavior === sap.ui.table.SelectionBehavior.RowOnly))
                );
            }

            function selectRowByCell(this: Table | TreeTable, event: sap.ui.base.Event): void {
                const index: number = event.getParameter("rowIndex");
                const ctrlKey = event.getParameter("ctrlKey") === true;
                if (!canSelectByCell(this, ctrlKey) || !(index >= 0 && index < (<any>this)._getTotalRowCount())) {
                    return;
                }
                if (this.isIndexSelected(index)) {
                    this.removeSelectionInterval(index, index);
                } else if (ctrlKey && this.getChooseType() === ibas.emChooseType.MULTIPLE) {
                    this.addSelectionInterval(index, index);
                } else {
                    this.setSelectionInterval(index, index);
                }
                event.preventDefault();
            }

            function fireCellEvent(this: Table | TreeTable, fire: Function, event: any, contextMenu?: Function): boolean {
                if (fire === this["fireCellClick"] && (event.ctrlKey || event.originalEvent?.ctrlKey)) {
                    const fireClick = fire;
                    fire = (parameters: object) => fireClick.call(this, { ...parameters, ctrlKey: true });
                }
                return (<any>sap.ui.table.Table.prototype)._findAndfireCellEvent.call(this, fire, event, contextMenu);
            }

            function handleCtrlPrimaryClick(this: Table | TreeTable, event: MouseEvent): void {
                // macOS 会把 Ctrl + 左键作为 contextmenu 事件发送。
                if (!event.ctrlKey || event.button !== 0 || !canSelectByCell(this, event.ctrlKey)) {
                    return;
                }
                const target = event.target;
                if (!(target instanceof Element)) {
                    return;
                }
                const cell = target.closest(".sapUiTableDataCell");
                if (!cell || cell.closest(".sapUiTable") !== event.currentTarget || target.closest(".sapUiTableGroupIcon, .sapUiTableTreeIcon")) {
                    return;
                }
                const interactive = (<any>sap.ui.table).utils.TableUtils.getInteractiveElements(cell);
                if (interactive?.toArray().some((element: Element) => element.contains(target))) {
                    return;
                }
                // Safari 会继续发送点击事件，由它处理选中。
                if (sap.ui.Device.browser.safari || fireCellEvent.call(this, this["fireCellClick"], event)) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }

            function attachCellSelection(table: Table | TreeTable): void {
                table.attachCellClick(undefined, selectRowByCell);
                table.attachBrowserEvent("contextmenu", handleCtrlPrimaryClick);
            }

            function attachNextDataSet(table: Table | TreeTable): void {
                table.attachEvent("_rowsUpdated", undefined, (event: sap.ui.base.Event) => {
                    if (!table["hasListeners"]("nextDataSet") || table.getBusy() || event.getParameter("reason") !== "VerticalScroll") {
                        return;
                    }
                    const lastFirstRow: number = (<any>table)._getMaxFirstVisibleRowIndex();
                    if (lastFirstRow <= 0 || table.getFirstVisibleRow() !== lastFirstRow) {
                        return;
                    }
                    const binding = table.getBinding("rows");
                    const model = binding?.getModel();
                    if (!(model instanceof sap.ui.model.json.JSONModel)) {
                        return;
                    }
                    // 用查询返回的最后一个根节点作游标，避免筛选和展开改变分页位置。
                    const data = model.getProperty(binding.getPath(), binding.getContext());
                    const rows = Array.isArray(data) ? data : data?.rows;
                    if (rows?.length > 0) {
                        table.setBusy(true);
                        table["fireNextDataSet"]({ data: rows[rows.length - 1] });
                    }
                });
            }

            function exportCellValue(cell: sap.ui.core.Control, column: ibas.DataTableColumn, includeImages: boolean): string {
                if (cell instanceof sap.m.InputBase) {
                    return cell.getValue();
                }
                if (cell instanceof sap.m.Text) {
                    return cell.getText(true);
                }
                if (cell instanceof sap.m.Link) {
                    return cell.getText();
                }
                if (includeImages && (cell instanceof sap.m.Avatar || cell instanceof sap.m.Image || cell instanceof sap.ui.core.Icon)) {
                    column.dataType = "Image";
                    return cell.getSrc();
                }
                if (cell instanceof sap.m.Select) {
                    return cell.getSelectedItem()?.getText() ?? "";
                }
                if (cell instanceof sap.m.ObjectAttribute || cell instanceof sap.m.ObjectIdentifier || cell instanceof sap.m.ObjectStatus) {
                    return [cell.getTitle(), cell.getText()].join("\t");
                }
                if (cell instanceof sap.m.ObjectNumber) {
                    return [cell.getNumber(), cell.getUnit()].join(" ");
                }
                if (cell instanceof sap.m.FlexBox) {
                    for (const item of cell.getItems()) {
                        const value = (item as sap.m.Text).getText?.();
                        if (!ibas.strings.isEmpty(value)) {
                            return value;
                        }
                    }
                }
                return "";
            }

            function exportTable(table: Table | TreeTable, onlySelected: boolean): ibas.DataTable {
                const data = new ibas.DataTable();
                const tree = table instanceof TreeTable;
                const groupColumn = table.getGroupBy();
                const columns = table.getColumns().filter((column) => column.getVisible() && column.getId() !== groupColumn);
                if (tree) {
                    const level = new ibas.DataTableColumn();
                    level.name = "$LEVEL";
                    level.description = ibas.i18n.prop("openui5_level");
                    data.columns.add(level);
                }
                const exportColumns = columns.map((column) => {
                    const result = new ibas.DataTableColumn();
                    const label = column.getLabel();
                    result.description = label instanceof sap.m.Label ? label.getText() : typeof label === "string" ? label : undefined;
                    result.name = ibas.strings.isEmpty(result.description) ? "." + column.getId() : column.getId();
                    data.columns.add(result);
                    return result;
                });
                const binding = table.getBinding("rows");
                if (!binding) {
                    return data;
                }

                let contexts: sap.ui.model.Context[];
                if (!tree && !groupColumn && binding instanceof sap.ui.model.json.JSONListBinding) {
                    const available: sap.ui.model.Context[] = binding.getAllCurrentContexts();
                    contexts = onlySelected ? table.getSelectedIndices().map((index) => available[index]) : available;
                } else {
                    // 树表通过自身的上下文代理返回层级，和渲染行使用同一来源。
                    const getContexts = (start: number, length: number): sap.ui.model.Context[] => table["_getContexts"](start, length, 0, true);
                    const count: number = table["_getTotalRowCount"]();
                    contexts = onlySelected ? table.getSelectedIndices().map((index) => getContexts(index, 1)[0]) : count > 0 ? getContexts(0, count) : [];
                }
                if (contexts.length === 0) {
                    return data;
                }

                // 在独立的控件上求值，复用列的类型和格式化器，无需调整表格可视行。
                const holder = new sap.m.VBox();
                const modelName: string = table["getBindingInfo"]("rows").model;
                table.addDependent(holder);
                try {
                    const cells = columns.map((column) => {
                        const template = column.getTemplate();
                        if (template instanceof sap.ui.core.Control) {
                            const cell = template.clone();
                            holder.addItem(cell);
                            return cell;
                        }
                        return undefined;
                    });
                    for (const context of contexts) {
                        if (!context) {
                            continue;
                        }
                        holder.setBindingContext(context, modelName);
                        const row = new ibas.DataTableRow();
                        if (tree) {
                            row.cells.add(context["_mProxyInfo"]?.level ?? 1);
                        }
                        cells.forEach((cell, index) => row.cells.add(exportCellValue(cell, exportColumns[index], !tree)));
                        data.rows.add(row);
                    }
                } finally {
                    table.removeDependent(holder);
                    holder.destroy();
                }
                return data;
            }

            export function enableRowReordering(table: DataTable | sap.extension.m.DataTable, aggregation: "rows" | "items", hasSortColumn: () => boolean): void {
                type DragSource = { binding: sap.ui.model.ListBinding; context: sap.ui.model.Context; row: object };
                type DragSession = {
                    setComplexData(key: string, source: DragSource): void;
                    getComplexData(key: string): DragSource | undefined;
                };
                const sourceKey = "ibas.rowReorder:" + table.getId();

                function getRowContext(control: sap.ui.core.Element): sap.ui.model.Context | undefined {
                    if (control?.getParent() === table) {
                        return control.getBindingContext(table["getBindingInfo"](aggregation)?.model);
                    }
                    return undefined;
                }

                function getBinding(): sap.ui.model.json.JSONListBinding | undefined {
                    const binding = table.getBinding(aggregation);
                    const property = table.getSortProperty();
                    if (
                        !(binding instanceof sap.ui.model.json.JSONListBinding) ||
                        !property ||
                        table.getSortIntervalStep() <= 0 ||
                        table.getBusy() ||
                        binding.isSuspended() ||
                        table["hasListeners"]("nextDataSet") ||
                        (table instanceof DataTable && !!table.getGroupBy()) ||
                        !hasSortColumn()
                    ) {
                        return undefined;
                    }
                    const sorters: sap.ui.model.Sorter[] = binding["aSorters"];
                    const sorter = sorters?.[0];
                    const rows = binding.getModel().getProperty(binding.getPath(), binding.getContext());
                    if (
                        sorters?.length !== 1 ||
                        sorter.getPath() !== property ||
                        sorter.isDescending() ||
                        sorter.getGroupFunction() ||
                        binding.getFilters(sap.ui.model.FilterType.Control).length > 0 ||
                        binding.getFilters(sap.ui.model.FilterType.Application).length > 0 ||
                        !Array.isArray(rows) ||
                        rows.length !== binding.getLength()
                    ) {
                        return undefined;
                    }
                    return binding;
                }

                table.addDragDropConfig(
                    new sap.ui.core.dnd.DragDropInfo("", {
                        sourceAggregation: aggregation,
                        targetAggregation: aggregation,
                        dropPosition: sap.ui.core.dnd.DropPosition.Between,
                        dropLayout: sap.ui.core.dnd.DropLayout.Vertical,
                        dragStart(event: sap.ui.base.Event): void {
                            const binding = getBinding();
                            const session = event.getParameter("dragSession") as DragSession;
                            const context = getRowContext(event.getParameter("target"));
                            const row = context?.getObject();
                            if (!binding || !session || !row || context.getModel() !== binding.getModel()) {
                                event.preventDefault();
                                return;
                            }
                            // 滚动时同一个行控件会绑定到其他记录，拖放会话保存起始记录。
                            session.setComplexData(sourceKey, { binding, context, row });
                        },
                        drop(event: sap.ui.base.Event): void {
                            const binding = getBinding();
                            const position = event.getParameter("dropPosition");
                            const session = event.getParameter("dragSession") as DragSession;
                            const source = session?.getComplexData(sourceKey);
                            const target = getRowContext(event.getParameter("droppedControl"));
                            if (
                                !binding ||
                                (position !== "Before" && position !== "After") ||
                                source?.binding !== binding ||
                                source.context.getObject() !== source.row ||
                                target?.getModel() !== binding.getModel()
                            ) {
                                return;
                            }
                            const contexts: sap.ui.model.Context[] = binding.getAllCurrentContexts();
                            const from = contexts.findIndex((context) => context?.getPath() === source.context.getPath());
                            const to = contexts.findIndex((context) => context?.getPath() === target.getPath());
                            const insertAt = to + (position === "After" ? 1 : 0) - (from < to ? 1 : 0);
                            if (from < 0 || to < 0 || from === to || from === insertAt || contexts.length !== binding.getLength()) {
                                return;
                            }
                            contexts.splice(insertAt, 0, contexts.splice(from, 1)[0]);
                            const rows = contexts.map((context) => context?.getObject());
                            if (rows.some((row) => !row || typeof row !== "object") || new Set(rows).size !== rows.length) {
                                return;
                            }
                            const property = table.getSortProperty();
                            const step = table.getSortIntervalStep();
                            rows.forEach((row, index) => {
                                const value = (index + 1) * step;
                                if (row[property] !== value) {
                                    row[property] = value;
                                }
                            });
                            binding.getModel().refresh(true);
                        }
                    })
                );
            }

            /**
             * 获取可视行数
             * @param defalutCount 默认值（未配置返回）
             */
            export function visibleRowCount(count: number): number {
                if (count > 8) {
                    return ibas.config.get(openui5.utils.CONFIG_ITEM_LIST_TABLE_VISIBLE_ROW_COUNT, count);
                }
                return ibas.config.get(openui5.utils.CONFIG_ITEM_ITEM_TABLE_VISIBLE_ROW_COUNT, count);
            }
            function findSelectionPlugin(table: Table | TreeTable): sap.ui.core.Element {
                return sap.ui.table.plugins?.SelectionPlugin?.findOn?.(table) ?? table.getPlugins?.()[0];
            }

            function findMultiSelectionPlugin(table: Table | TreeTable): sap.ui.table.plugins.MultiSelectionPlugin {
                const plugin = findSelectionPlugin(table);
                const MultiSelectionPlugin = sap.ui.table.plugins?.MultiSelectionPlugin;
                return MultiSelectionPlugin && plugin instanceof MultiSelectionPlugin ? plugin : undefined;
            }

            function keepOneSelected(this: Table | TreeTable): void {
                if (this.getChooseType() !== ibas.emChooseType.SINGLE) {
                    return;
                }
                const indices: number[] = this.getSelectedIndices();
                if (indices.length > 1) {
                    const lead = this.getSelectedIndex();
                    this.setSelectedIndex(indices.indexOf(lead) >= 0 ? lead : indices[indices.length - 1]);
                }
            }

            function keepOnePluginSelected(event: sap.ui.base.Event): void {
                const table = (<sap.ui.table.plugins.MultiSelectionPlugin>event.getSource()).getParent() as Table | TreeTable;
                if (table?.getChooseType) {
                    keepOneSelected.call(table);
                }
            }

            function bindSingleSelection(table: Table | TreeTable): void {
                table.detachRowSelectionChange(keepOneSelected);
                const plugin = findMultiSelectionPlugin(table);
                plugin?.detachSelectionChange(keepOnePluginSelected);
                if (table.getChooseType() === ibas.emChooseType.SINGLE) {
                    if (plugin) {
                        plugin.attachSelectionChange(undefined, keepOnePluginSelected);
                    } else {
                        table.attachRowSelectionChange(undefined, keepOneSelected);
                    }
                    keepOneSelected.call(table);
                }
            }

            function setChooseType(this: Table | TreeTable, value: ibas.emChooseType): Table | TreeTable {
                if (this.getChooseType() === value) {
                    return this;
                }
                this["setProperty"]("chooseType", value);
                this.setEnableSelectAll(value === ibas.emChooseType.MULTIPLE);
                if (value === ibas.emChooseType.SINGLE || value === ibas.emChooseType.MULTIPLE) {
                    // 单选沿用复选框外观，实际选择只保留一行。
                    this.setSelectionMode(sap.ui.table.SelectionMode.MultiToggle);
                } else {
                    this.setSelectionMode(sap.ui.table.SelectionMode.None);
                }
                bindSingleSelection(this);
                return this;
            }

            function applyTableSettings(this: Table | TreeTable, settings: any, scope?: any): Table | TreeTable {
                if (settings && Object.prototype.hasOwnProperty.call(settings, "enableSelectAll")) {
                    // 先挂载调用方提供的插件，再根据 enableSelectAll 决定是否自动创建。
                    const { enableSelectAll, ...otherSettings } = settings;
                    settings = { ...otherSettings, enableSelectAll };
                }
                sap.ui.table.Table.prototype.applySettings.call(this, settings, scope);
                bindSingleSelection(this);
                return this;
            }

            function setEnableSelectAll(this: SelectionTable, value?: boolean): Table | TreeTable {
                const MultiSelectionPlugin = sap.ui.table.plugins?.MultiSelectionPlugin;
                const plugin = findSelectionPlugin(this);
                const ownedPlugin = this._autoSelectionPlugin;
                const needsPlugin = value === false && this.getChooseType() === ibas.emChooseType.MULTIPLE && !!MultiSelectionPlugin;
                if ((needsPlugin && !plugin) || (!needsPlugin && plugin && plugin === ownedPlugin)) {
                    const selection = captureRowSelection(this);
                    const mode = this.getSelectionMode();
                    this.clearSelection();
                    if (needsPlugin) {
                        const created = new MultiSelectionPlugin(undefined, {
                            selectionMode: mode,
                            showHeaderSelector: true,
                            selectionChange: (event: sap.ui.base.Event): void => {
                                this["fireRowSelectionChange"]({ rowIndices: event.getParameter("rowIndices") ?? event.getParameter("indices") });
                            }
                        });
                        this._autoSelectionPlugin = created;
                        if (MultiSelectionPlugin.findOn) {
                            this.addDependent(created);
                        } else {
                            this.addPlugin(created);
                        }
                    } else {
                        delete this._autoSelectionPlugin;
                        ownedPlugin.destroy();
                        this.setSelectionMode(mode);
                    }
                    if (selection && this.getBinding("rows") === selection.binding) {
                        for (const row of selection.rows) {
                            if (matchesSelectedRow(this, row)) {
                                this.addSelectionInterval(row.index, row.index);
                            }
                        }
                    }
                }
                return sap.ui.table.Table.prototype.setEnableSelectAll.call(this, value);
            }

            function finishPluginSelection(table: SelectionTable, plugin: sap.ui.table.plugins.MultiSelectionPlugin, selection: Promise<any>): Promise<any> {
                return Promise.resolve(selection).catch((error) => {
                    // 插件已切换或销毁时，该操作已取消。现用插件的异常仍交给调用方。
                    if (!plugin.isDestroyed() && findMultiSelectionPlugin(table) === plugin) {
                        throw error;
                    }
                });
            }

            const selectionMethods = {
                setSelectionMode(this: Table | TreeTable, mode: sap.ui.table.SelectionMode): Table | TreeTable {
                    const plugin = findMultiSelectionPlugin(this);
                    if (plugin) {
                        plugin.setSelectionMode(mode);
                        return this;
                    }
                    return sap.ui.table.Table.prototype.setSelectionMode.call(this, mode);
                },
                getSelectedIndex(this: Table | TreeTable): number {
                    const plugin = findMultiSelectionPlugin(this);
                    if (plugin) {
                        return plugin["getSelectedIndex"]();
                    }
                    const getter = sap.ui.table.Table.prototype["getSelectedIndex"];
                    return getter ? getter.call(this) : (this.getSelectedIndices()[0] ?? -1);
                },
                setSelectedIndex(this: Table | TreeTable, index: number, payload?: any): Table | TreeTable | Promise<any> {
                    const plugin = findMultiSelectionPlugin(this);
                    return plugin ? finishPluginSelection(this, plugin, plugin.setSelectedIndex(index, payload)) : sap.ui.table.Table.prototype.setSelectedIndex.call(this, index);
                },
                clearSelection(this: Table | TreeTable, payload?: any): Table | TreeTable {
                    const plugin = findMultiSelectionPlugin(this);
                    if (plugin) {
                        plugin.clearSelection(payload);
                        return this;
                    }
                    return sap.ui.table.Table.prototype.clearSelection.call(this);
                },
                selectAll(this: Table | TreeTable, payload?: any): Table | TreeTable | Promise<any> {
                    const plugin = findMultiSelectionPlugin(this);
                    if (!plugin) {
                        return sap.ui.table.Table.prototype.selectAll.call(this);
                    }
                    const rowCount: number = plugin["getSelectableCount"]?.() ?? (<any>this)._getTotalRowCount();
                    if (rowCount === 0 || plugin.getSelectionMode() !== sap.ui.table.SelectionMode.MultiToggle) {
                        return Promise.resolve();
                    }
                    const selection = plugin.getLimit() > 0 ? plugin.addSelectionInterval(0, rowCount - 1, payload) : plugin.selectAll(payload);
                    return finishPluginSelection(this, plugin, selection);
                },
                getSelectedIndices(this: Table | TreeTable): number[] {
                    const plugin = findMultiSelectionPlugin(this);
                    return plugin ? plugin.getSelectedIndices() : sap.ui.table.Table.prototype.getSelectedIndices.call(this);
                },
                addSelectionInterval(this: Table | TreeTable, from: number, to: number, payload?: any): Table | TreeTable | Promise<any> {
                    const plugin = findMultiSelectionPlugin(this);
                    if (!plugin) {
                        return sap.ui.table.Table.prototype.addSelectionInterval.call(this, from, to);
                    }
                    const selection = this.getChooseType() === ibas.emChooseType.SINGLE ? plugin.setSelectedIndex(to, payload) : plugin.addSelectionInterval(from, to, payload);
                    return finishPluginSelection(this, plugin, selection);
                },
                setSelectionInterval(this: Table | TreeTable, from: number, to: number, payload?: any): Table | TreeTable | Promise<any> {
                    const plugin = findMultiSelectionPlugin(this);
                    if (!plugin) {
                        return sap.ui.table.Table.prototype.setSelectionInterval.call(this, from, to);
                    }
                    const selection = this.getChooseType() === ibas.emChooseType.SINGLE ? plugin.setSelectedIndex(to, payload) : plugin.setSelectionInterval(from, to, payload);
                    return finishPluginSelection(this, plugin, selection);
                },
                removeSelectionInterval(this: Table | TreeTable, from: number, to: number, payload?: any): Table | TreeTable {
                    const plugin = findMultiSelectionPlugin(this);
                    if (plugin) {
                        plugin.removeSelectionInterval(from, to, payload);
                        return this;
                    }
                    return sap.ui.table.Table.prototype.removeSelectionInterval.call(this, from, to);
                },
                isIndexSelected(this: Table | TreeTable, index: number): boolean {
                    const plugin = findMultiSelectionPlugin(this);
                    return plugin ? plugin.isIndexSelected(index) : sap.ui.table.Table.prototype.isIndexSelected.call(this, index);
                }
            };
            /**
             * 表格
             */
            sap.ui.table.Table.extend("sap.extension.table.Table", {
                metadata: {
                    properties: {
                        /** 行选择 */
                        selectionBehavior: { type: "string", defaultValue: sap.ui.table.SelectionBehavior.Row },
                        /** 选择方式 */
                        chooseType: { type: "int", defaultValue: ibas.emChooseType.MULTIPLE }
                    },
                    events: {
                        nextDataSet: {
                            parameters: {
                                data: {
                                    type: "any"
                                }
                            }
                        },
                        rowDoubleClick: {
                            parameters: {
                                row: {
                                    type: sap.ui.table.Row
                                }
                            }
                        }
                    }
                },
                renderer: {},
                /**
                 * 获取选择类型
                 */
                getChooseType(this: Table): ibas.emChooseType {
                    return this.getProperty("chooseType");
                },
                applySettings: applyTableSettings,
                setChooseType,
                setEnableSelectAll,
                /**
                 * 获取选择的数据
                 */
                getSelecteds<T>(this: Table): ibas.IList<T> {
                    let selecteds: ibas.IList<T> = new ibas.ArrayList<T>();
                    for (let item of this.getSelectedIndices()) {
                        let object: any = this.getContextByIndex(item)?.getObject();
                        if (!ibas.objects.isNull(object)) {
                            selecteds.push(object);
                        }
                    }
                    return selecteds;
                },
                /**
                 * 获取未选择的数据
                 */
                getUnSelecteds<T>(this: Table): ibas.IList<T> {
                    let selecteds: ibas.IList<T> = new ibas.ArrayList<T>();
                    let index: number = 0;
                    let context: sap.ui.model.Context = this.getContextByIndex(index);
                    while (!ibas.objects.isNull(context)) {
                        let object: any = context.getObject();
                        if (!ibas.objects.isNull(object)) {
                            selecteds.push(object);
                        }
                        context = this.getContextByIndex(++index);
                    }
                    for (let item of this.getSelectedIndices()) {
                        let object: any = this.getContextByIndex(item)?.getObject();
                        if (!ibas.objects.isNull(object)) {
                            selecteds.remove(object);
                        }
                    }
                    return selecteds;
                },
                /**
                 * 导出内容
                 */
                toDataTable(this: Table, onlySelected?: boolean): ibas.DataTable {
                    return exportTable(this, onlySelected);
                },
                init(this: Table): void {
                    // 基类初始化
                    (<any>sap.ui.table.Table.prototype).init.apply(this, arguments);
                    this.attachRowSelectionChange(undefined, () => {
                        this[ROW_SELECTION] = this.getBinding("rows") instanceof sap.ui.model.json.JSONListBinding ? captureRowSelection(this) : undefined;
                    });
                    attachNextDataSet(this);
                    attachCellSelection(this);
                    // 浏览器双击事件
                    this.attachBrowserEvent("dblclick", (event: any) => {
                        let index: number = event.target?.parentElement?.offsetParent?.rowIndex;
                        if (index > 0) {
                            this.fireRowDoubleClick({ row: this.getRows()[index - 1] });
                        }
                    });
                },
                updateRows(this: Table, reason: string): void {
                    const binding = this.getBinding("rows");
                    const selection: RowSelection = this[ROW_SELECTION];
                    if (reason === "change" && binding instanceof sap.ui.model.json.JSONListBinding && selection?.binding === binding && selection.rows.length > 0) {
                        const plugin = (<any>this)._getSelectionPlugin?.();
                        const indexSelection = plugin?.oInnerSelectionPlugin ?? plugin;
                        const count = binding.getLength();
                        if (indexSelection?._iTotalRowCount > 0 && count > indexSelection._iTotalRowCount && selection.rows.every((row) => matchesSelectedRow(this, row))) {
                            // 原选择仍指向同一批记录，跳过选择插件因行数增加而清选的分支。
                            indexSelection._iTotalRowCount = count;
                            if (plugin === indexSelection) {
                                plugin._getHeaderSelector?.()?.setCheckBoxSelected(false);
                            }
                        }
                    }
                    (<any>sap.ui.table.Table.prototype).updateRows.apply(this, arguments);
                },
                _findAndfireCellEvent(this: Table, fnFire: Function, oEvent: any, fnContextMenu: any): boolean {
                    // 回车事件，跳过cellClick事件
                    if (oEvent.type === "sapenter") {
                        // sap/ui/table/extensions/KeyboardDelegate-dbg.js #501
                        let bEnterActionMode: boolean = !this.hasListeners("cellClick");
                        // 原代码不执行，改为执行
                        if (!bEnterActionMode) {
                            let $InteractiveElements: any = (<any>sap.ui.table).utils.TableUtils.getInteractiveElements(oEvent.target);
                            if ($InteractiveElements) {
                                (<any>this)._getKeyboardExtension().setActionMode(true);
                            }
                        }
                        return true;
                    }
                    return fireCellEvent.call(this, fnFire, oEvent, fnContextMenu);
                },
                setModel(this: Table, oModel: sap.ui.model.Model | null | undefined, sName?: string): Table {
                    const rowsBinding = this["getBindingInfo"]("rows");
                    const current = this.getModel(sName);
                    const next = oModel ?? (<sap.ui.base.ManagedObject>this.getParent())?.getModel(sName);
                    if (rowsBinding && rowsBinding.model === sName && current && current !== next) {
                        this.clearSelection();
                        this.getColumns().forEach((column) => {
                            column.setFilterValue();
                            column.setFiltered(false);
                        });
                    }
                    return sap.ui.table.Table.prototype.setModel.apply(this, arguments);
                },
                ...selectionMethods
            });
            /**
             * 表格列
             */
            sap.ui.table.Column.extend("sap.extension.table.Column", {
                metadata: {
                    properties: {
                        /** 列宽 */
                        width: { type: "sap.ui.core.CSSSize", group: "Dimension", defaultValue: "10rem" }
                    },
                    events: {}
                },
                setTemplate(this: Column, value: sap.ui.core.Control | string): Column {
                    if (value instanceof sap.m.Select) {
                        value.setWidth("100%");
                    } else if (value instanceof sap.m.ComboBox) {
                        value.setWidth("100%");
                    }
                    sap.ui.table.Column.prototype.setTemplate.apply(this, arguments);
                    return this;
                },
                /** 重构设置 */
                applySettings(this: Column, mSettings: any, oScope?: any): Column {
                    if (!mSettings.autoResizable) {
                        mSettings.autoResizable = true;
                    }
                    if (!mSettings.width) {
                        let template: any = mSettings.template;
                        if (template instanceof sap.ui.core.Control) {
                            let path: string = managedobjects.bindingPath(template, "bindingValue");
                            if (path) {
                                if (path === ibas.BO_PROPERTY_NAME_DOCENTRY || path === ibas.BO_PROPERTY_NAME_LINEID || path === ibas.BO_PROPERTY_NAME_OBJECTKEY) {
                                    mSettings.width = "6rem";
                                } else if (
                                    path === ibas.BO_PROPERTY_NAME_APPROVALSTATUS ||
                                    path === ibas.BO_PROPERTY_NAME_DOCUMENTSTATUS ||
                                    path === ibas.BO_PROPERTY_NAME_LINESTATUS ||
                                    path === ibas.BO_PROPERTY_NAME_STATUS
                                ) {
                                    mSettings.width = "8rem";
                                } else if (path === ibas.BO_PROPERTY_NAME_CANCELED || path === ibas.BO_PROPERTY_NAME_DELETED || path === "printed" || path === "activated") {
                                    mSettings.width = "7rem";
                                }
                            }
                        }
                    }
                    return sap.ui.table.Column.prototype.applySettings.apply(this, arguments);
                },
                ofCell(oCell: any): any {
                    return (<any>sap.ui.table.Column).ofCell.apply(this, arguments);
                }
            });

            function createRowSettings(type: "Document" | "DocumentLine" | "MasterData"): sap.ui.table.RowSettings {
                if (type === "Document") {
                    return new sap.ui.table.RowSettings("", {
                        highlight: {
                            parts: [
                                {
                                    path: "documentStatus",
                                    type: new data.DocumentStatus()
                                },
                                {
                                    path: "approvalStatus",
                                    type: new data.ApprovalStatus()
                                },
                                {
                                    path: "canceled",
                                    type: new data.YesNo()
                                },
                                {
                                    path: "deleted",
                                    type: new data.YesNo()
                                }
                            ],
                            formatter(
                                documentStatus: ibas.emDocumentStatus,
                                approvalStatus: ibas.emApprovalStatus,
                                canceled: ibas.emYesNo,
                                deleted: ibas.emYesNo
                            ): sap.ui.core.ValueState {
                                return data.status(documentStatus, approvalStatus, canceled, deleted);
                            }
                        }
                    });
                } else if (type === "DocumentLine") {
                    return new sap.ui.table.RowSettings("", {
                        highlight: {
                            parts: [
                                {
                                    path: "lineStatus",
                                    type: new data.DocumentStatus()
                                },
                                {
                                    path: "canceled",
                                    type: new data.YesNo()
                                },
                                {
                                    path: "deleted",
                                    type: new data.YesNo()
                                }
                            ],
                            formatter(lineStatus: ibas.emDocumentStatus, canceled: ibas.emYesNo, deleted: ibas.emYesNo): sap.ui.core.ValueState {
                                return data.status(lineStatus, undefined, canceled, deleted);
                            }
                        }
                    });
                } else if (type === "MasterData") {
                    return new sap.ui.table.RowSettings("", {
                        highlight: {
                            parts: [
                                {
                                    path: "activated",
                                    type: new data.YesNo()
                                },
                                {
                                    path: "deleted",
                                    type: new data.YesNo()
                                },
                                {
                                    path: "approvalStatus",
                                    type: new data.ApprovalStatus()
                                }
                            ],
                            formatter(activated: ibas.emYesNo, deleted: ibas.emYesNo, approvalStatus: ibas.emApprovalStatus): sap.ui.core.ValueState {
                                // tslint:disable-next-line: triple-equals
                                if ((typeof activated === "number" && activated === ibas.emYesNo.NO) || (typeof activated === "string" && activated === ibas.emYesNo.NO)) {
                                    return sap.ui.core.ValueState.Error;
                                }
                                return data.status(ibas.emDocumentStatus.RELEASED, approvalStatus, undefined, deleted);
                            }
                        }
                    });
                }
                return undefined;
            }
            /**
             * 数据表格
             */
            Table.extend("sap.extension.table.DataTable", {
                metadata: {
                    properties: {
                        /** 数据信息 */
                        dataInfo: { type: "any" },
                        /** 属性过滤器 */
                        propertyFilter: { type: "function" },
                        /** 排序属性 */
                        sortProperty: { type: "string" },
                        /** 排序间隔步长，0:不支持调整 */
                        sortIntervalStep: { type: "int", defaultValue: 0 }
                    },
                    events: {
                        updatePropertyColumns: {
                            parameters: {
                                boInfo: {
                                    type: "any"
                                }
                            }
                        }
                    }
                },
                renderer: {},
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: DataTable): { code: string; name?: string } | string | Function | shell.bo.IBizObjectInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: DataTable, value: { code: string; name?: string } | string | Function | shell.bo.IBizObjectInfo): DataTable {
                    repositories.latestRequest(this);
                    return this.setProperty("dataInfo", value);
                },
                /**
                 * 获取属性过滤器
                 */
                getPropertyFilter(): Function {
                    return this.getProperty("propertyFilter");
                },
                /**
                 * 设置属性过滤器
                 * @param value 过滤器
                 */
                setPropertyFilter(value: (property: shell.bo.IBizPropertyInfo) => boolean): DataTable {
                    return this.setProperty("propertyFilter", value);
                },
                /** 重构设置 */
                applySettings(this: DataTable, mSettings: any): DataTable {
                    if (!mSettings) {
                        mSettings = {};
                    }
                    if (typeof mSettings?.dataInfo === "function") {
                        if (mSettings.rowSettingsTemplate === undefined) {
                            if (mSettings.dataInfo.prototype instanceof ibas.BODocument) {
                                mSettings.rowSettingsTemplate = createRowSettings("Document");
                            } else if (mSettings.dataInfo.prototype instanceof ibas.BODocumentLine) {
                                mSettings.rowSettingsTemplate = createRowSettings("DocumentLine");
                            } else if (mSettings.dataInfo.prototype instanceof ibas.BOMasterData) {
                                mSettings.rowSettingsTemplate = createRowSettings("MasterData");
                            }
                        }
                    }
                    // 添加表格显示排序相关设置
                    if (!ibas.strings.isEmpty(mSettings?.sortProperty)) {
                        if (typeof mSettings.rows === "string") {
                            let path: string = mSettings.rows;
                            if (ibas.strings.isWith(path, "{", "}")) {
                                path = path.substring(1, path.length - 1);
                            }
                            mSettings.rows = {
                                path: path
                            };
                        }
                        if (typeof mSettings.rows === "object" && !ibas.strings.isEmpty(mSettings.rows.path) && ibas.objects.isNull(mSettings.rows.sorter)) {
                            mSettings.rows.sorter = [new sap.ui.model.Sorter(mSettings.sortProperty, false)];
                            // 拖动排序，当排序列显示时才激活
                        }
                    }
                    /*
                    // 不自动开启冻结列，通过魔法棒开启
                    if (ibas.objects.isNull(mSettings?.enableColumnFreeze)) {
                        mSettings.enableColumnFreeze = true;
                    }
                    */
                    Table.prototype.applySettings.apply(this, arguments);
                    // 根据绑定对象刷新列
                    if (mSettings?.dataInfo) {
                        this.updatePropertyColumns();
                    }
                    return this;
                },
                updatePropertyColumns(this: DataTable, boInfo?: shell.bo.IBizObjectInfo): void {
                    const isCurrent = repositories.latestRequest(this);
                    if (ibas.objects.isNull(boInfo)) {
                        let dataInfo: any = this.getDataInfo();
                        if (typeof dataInfo === "string") {
                            dataInfo = {
                                code: dataInfo
                            };
                        } else if (typeof dataInfo === "function") {
                            dataInfo = {
                                code: dataInfo.BUSINESS_OBJECT_CODE,
                                name: ibas.objects.nameOf(dataInfo)
                            };
                        }
                        if (dataInfo && typeof dataInfo === "object") {
                            if (dataInfo.properties instanceof Array) {
                                this.updatePropertyColumns(dataInfo);
                            } else {
                                let info: { code: string; name?: string } = dataInfo;
                                let boRepository: shell.bo.IBORepositoryShell = ibas.boFactory.create(shell.bo.BO_REPOSITORY_SHELL);
                                boRepository.fetchBizObjectInfo({
                                    user: ibas.variablesManager.getValue(ibas.VARIABLE_NAME_USER_CODE),
                                    boCode: ibas.config.applyVariables(info.code),
                                    boName: info.name,
                                    onCompleted: (opRslt) => {
                                        if (!isCurrent()) {
                                            return;
                                        }
                                        if (opRslt.resultCode !== 0) {
                                            ibas.logger.log(new Error(opRslt.message));
                                        } else if (opRslt.resultObjects.length > 0) {
                                            let boInfo: shell.bo.IBizObjectInfo = opRslt.resultObjects.firstOrDefault();
                                            if (!ibas.objects.isNull(boInfo)) {
                                                if (ibas.objects.isNull(this.getRowSettingsTemplate())) {
                                                    if (boInfo.type === "Document") {
                                                        this.setRowSettingsTemplate(createRowSettings("Document"));
                                                    } else if (boInfo.type === "DocumentLine") {
                                                        this.setRowSettingsTemplate(createRowSettings("DocumentLine"));
                                                    } else if (boInfo.type === "MasterData") {
                                                        this.setRowSettingsTemplate(createRowSettings("MasterData"));
                                                    }
                                                }
                                                this.updatePropertyColumns(boInfo);
                                                // 已加载数据，则重置
                                                let model: any = this.getModel();
                                                if (model !== undefined) {
                                                    this.setModel(undefined);
                                                    this.setModel(model);
                                                }
                                            }
                                        }
                                    }
                                });
                            }
                        }
                    } else {
                        propertyColumns.call(this, boInfo);
                    }
                }
            });

            function propertyColumns(this: DataTable, boInfo: shell.bo.IBizObjectInfo): void {
                if (!boInfo || !(boInfo.properties instanceof Array)) {
                    return;
                }
                const propertyFilter = this.getPropertyFilter();
                const generated = factories.regenerateProperties(this);
                // 只读列表（遍历列，存在输入框则非只读）
                let readonly: boolean = true;
                // 补充列绑定属性信息
                let ptyColumnMap: Map<shell.bo.IBizPropertyInfo, ui.table.Column | ui.table.Column[]> = new Map<any, any>();
                const matchedColumns = new Set<ui.table.Column>();
                for (let column of this.getColumns()) {
                    let template: sap.ui.core.Control | string = column.getTemplate();
                    if (readonly && template instanceof sap.m.InputBase) {
                        readonly = false;
                    }
                    if (template instanceof sap.ui.core.Control) {
                        let bindingPath: string = managedobjects.bindingPath(template);
                        let index: number = boInfo.properties.findIndex((c) => c && ibas.strings.equalsIgnoreCase(c.name, bindingPath));
                        if (index < 0 && ibas.strings.isWith(bindingPath, "userFields/", undefined)) {
                            if ((<any>column).getPropertyInfo instanceof Function) {
                                index = boInfo.properties.findIndex((c) => c && ibas.strings.equalsIgnoreCase(c.name, (<any>column).getPropertyInfo()?.name));
                            }
                        }
                        if (index < 0) {
                            continue;
                        }
                        let property: shell.bo.IBizPropertyInfo = boInfo.properties[index];
                        if (ibas.objects.isNull(property)) {
                            continue;
                        }
                        matchedColumns.add(column);
                        if (column instanceof DataColumn) {
                            column.setPropertyInfo(property);
                        }
                        if (property.authorised === ibas.emAuthoriseType.NONE) {
                            continue;
                        }
                        if (ptyColumnMap.has(property)) {
                            ptyColumnMap.set(property, ibas.arrays.create(ptyColumnMap.get(property), column));
                        } else {
                            ptyColumnMap.set(property, column);
                        }
                    }
                }
                // 创建不存在的列
                for (let property of boInfo.properties) {
                    if (ibas.objects.isNull(property)) {
                        continue;
                    }
                    if (ibas.objects.isNull(property.authorised)) {
                        continue;
                    }
                    if (property.authorised === ibas.emAuthoriseType.NONE || propertyFilter?.call(this, property) === false) {
                        continue;
                    }
                    if (ptyColumnMap.has(property)) {
                        continue;
                    }
                    let column: DataColumn = new DataColumn("", {
                        propertyInfo: property,
                        label: new sap.m.Label("", {
                            text: property.systemed !== true ? property.description : ibas.i18n.prop(ibas.strings.format("bo_{0}_{1}", boInfo.name, property.name).toLowerCase()),
                            required: readonly ? false : property.required
                        }),
                        template: factories.newComponent(
                            property,
                            readonly ? "Text" : "Input",
                            readonly
                                ? undefined
                                : (event) => {
                                      let source: any = sap.ui.getCore().byId(event.getParameter("id"));
                                      if (source instanceof sap.m.Input && event.getId() === "changed") {
                                          let chsInfo: string = source.getTooltip_AsString();
                                          if (ibas.strings.isEmpty(chsInfo)) {
                                              return;
                                          }
                                          let criteria: ibas.ICriteria = ibas.criterias.valueOf(chsInfo);
                                          if (ibas.strings.isEmpty(criteria.remarks)) {
                                              return;
                                          }
                                          let selecteds: any[] = event.getParameter("selecteds");
                                          if (!(selecteds instanceof Array)) {
                                              return;
                                          }
                                          let boData: any = source.getBindingContext()?.getObject();
                                          if (!(boData instanceof ibas.BusinessObject)) {
                                              return;
                                          }
                                          for (let pItem of criteria.remarks.split(";")) {
                                              if (pItem.indexOf("=") <= 0) {
                                                  continue;
                                              }
                                              let value: any;
                                              let tarName: string = ibas.strings.trim(pItem.split("=")[0]);
                                              let surName: string = ibas.strings.trim(pItem.split("=")[1]);
                                              if (selecteds.length === 1) {
                                                  for (let item of selecteds) {
                                                      if (item instanceof ibas.BusinessObject && ibas.strings.isWith(surName, "U_", undefined)) {
                                                          let userField: ibas.IUserField = item?.userFields?.get(surName);
                                                          if (!ibas.objects.isNull(userField)) {
                                                              value = userField.value;
                                                          }
                                                      } else if (item instanceof Object) {
                                                          value = item[surName];
                                                      } else {
                                                          value = item;
                                                      }
                                                  }
                                              } else {
                                                  let builder: ibas.StringBuilder = new ibas.StringBuilder();
                                                  builder.map(null, "");
                                                  builder.map(undefined, "");
                                                  for (let item of selecteds) {
                                                      if (builder.length > 0) {
                                                          builder.append(ibas.DATA_SEPARATOR);
                                                      }
                                                      if (item instanceof ibas.BusinessObject && ibas.strings.isWith(surName, "U_", undefined)) {
                                                          let userField: ibas.IUserField = item?.userFields?.get(surName);
                                                          if (!ibas.objects.isNull(userField)) {
                                                              builder.append(userField.value);
                                                          }
                                                      } else if (item instanceof Object) {
                                                          builder.append(item[surName]);
                                                      } else {
                                                          builder.append(item);
                                                      }
                                                  }
                                                  value = builder.toString();
                                              }
                                              // 通过主对象赋值
                                              if (ibas.strings.isWith(tarName, "U_", undefined)) {
                                                  let userField: ibas.IUserField = boData?.userFields.get(tarName);
                                                  if (!ibas.objects.isNull(userField)) {
                                                      userField.value = value;
                                                  }
                                              } else {
                                                  boData[tarName] = value;
                                              }
                                          }
                                      }
                                  }
                        )
                    });
                    ptyColumnMap.set(property, generated(column));
                }
                // 补充列功能
                for (let property of ptyColumnMap.keys()) {
                    for (let column of ibas.arrays.create(ptyColumnMap.get(property))) {
                        let template: sap.ui.core.Control | string = column.getTemplate();
                        if (template instanceof sap.ui.core.Control) {
                            if (property.authorised === ibas.emAuthoriseType.READ) {
                                controls.nonEditable(template);
                                // 已被应用，则重新设置
                                if (this.hasModel()) {
                                    column.setTemplate(template);
                                }
                            } else if (property.authorised === ibas.emAuthoriseType.ALL) {
                                if (column.getVisible() === false) {
                                    column.setVisible(true);
                                }
                            }
                            if (property.searched === true) {
                                column.setSortProperty(property.name);
                                column.setFilterProperty(property.name);
                                if (ibas.strings.equalsIgnoreCase(property.dataType, "NUMERIC")) {
                                    if ((<any>column.getTemplate()).getDataInfo instanceof Function && (<any>column.getTemplate()).getDataInfo()) {
                                        column.setFilterType(new sap.extension.data.Alphanumeric());
                                    } else {
                                        column.setFilterType(new sap.ui.model.type.Integer());
                                    }
                                } else if (ibas.strings.equalsIgnoreCase(property.dataType, "DECIMAL")) {
                                    column.setFilterType(new sap.ui.model.type.Float());
                                } else if (ibas.strings.equalsIgnoreCase(property.dataType, "DATE")) {
                                    if (ibas.strings.equalsIgnoreCase(property.editType, "TIME")) {
                                        column.setFilterType(new sap.ui.model.type.Integer());
                                    } else {
                                        column.setFilterType(new sap.ui.model.type.Date());
                                    }
                                } else if (ibas.strings.equalsIgnoreCase(property.dataType, "ALPHANUMERIC")) {
                                    if (column.getTemplate() instanceof sap.ui.core.Control) {
                                        let bind: any = (<any>column.getTemplate()).getBindingInfo("bindingValue");
                                        if (!ibas.objects.isNull(bind) && bind.parts instanceof Array && bind.parts.length === 1) {
                                            let type: any = bind.parts[0].type;
                                            if (type instanceof sap.extension.data.Enum && !ibas.objects.isNull(type.enumType)) {
                                                column.setFilterType(function (value: any): any {
                                                    for (let key in type.enumType) {
                                                        if (ibas.enums.describe(type.enumType, type.enumType[key]).indexOf(value) !== -1) {
                                                            return key.toString();
                                                        }
                                                    }
                                                });
                                            }
                                        }
                                    }
                                }
                            }
                            if (property.required === true) {
                                let label: any = column.getLabel();
                                if (label instanceof sap.m.Label) {
                                    label.setRequired(true);
                                }
                            }
                            if (!ibas.strings.isEmpty(property.width)) {
                                let value: string = property.width;
                                if (!(value.endsWith("px") || value.endsWith("rem"))) {
                                    value += "rem";
                                }
                                column.setWidth(value);
                            }
                        }
                    }
                }
                // 列排序并添加
                let oColumn: ibas.IList<ui.table.Column> = ibas.arrays.create(this.getColumns());
                for (let i: number = 0; i < oColumn.length; i++) {
                    let column: any = oColumn[i];
                    if (matchedColumns.has(column)) {
                        continue;
                    }
                    ptyColumnMap.set(<any>{ position: i }, column);
                }
                for (let item of oColumn.reverse()) {
                    this.removeColumn(item);
                }
                for (let property of ibas.arrays.create(ptyColumnMap.keys()).sort((a, b) => a.position - b.position)) {
                    for (let column of ibas.arrays.create(ptyColumnMap.get(property))) {
                        if (property.position > 0) {
                            this.insertColumn(column, property.position);
                        } else {
                            this.addColumn(column);
                        }
                    }
                }
                if (this.getSortIntervalStep() > 0 && this.getSortProperty() && this.getDragDropConfig().length === 0) {
                    enableRowReordering(this, "rows", () =>
                        this.getColumns().some(
                            (column) => column instanceof DataColumn && column.getVisible() && ibas.strings.equalsIgnoreCase(column.getPropertyInfo()?.name, this.getSortProperty())
                        )
                    );
                }
                // 触发事件
                this.fireUpdatePropertyColumns({ boInfo: boInfo });
            }

            /**
             * 数据表格列
             */
            Column.extend("sap.extension.table.DataColumn", {
                metadata: {
                    properties: {
                        /** 属性信息 */
                        propertyInfo: { type: "any" }
                    },
                    events: {}
                },
                /**
                 * 获取属性信息
                 */
                getPropertyInfo(this: Column): shell.bo.IBizPropertyInfo {
                    return this.getProperty("propertyInfo");
                },
                /**
                 * 设置属性信息
                 * @param value 值
                 */
                setPropertyInfo(this: Column, value: shell.bo.IBizPropertyInfo): Column {
                    return this.setProperty("propertyInfo", value);
                },
                filter(sValue: any): void {
                    let oTable: any = this.getParent();
                    if (oTable && oTable.isBound("rows")) {
                        // notify the event listeners
                        let bExecuteDefault: boolean = oTable.fireFilter({
                            column: this,
                            value: sValue
                        });
                        if (bExecuteDefault) {
                            const isCurrent = repositories.latestRequest(oTable);
                            const binding = oTable.getBinding("rows");
                            this.setProperty("filtered", !!sValue, true);
                            this.setProperty("filterValue", sValue, true);

                            let oMenu: any = this.getMenu();
                            if (this._bMenuIsColumnMenu) {
                                // update column menu input field
                                oMenu._setFilterValue(sValue);
                            }

                            let aFilters: any[] = [];
                            let aCols: any[] = oTable.getColumns();
                            // 异步的过滤器
                            let asyncFilters: Map<sap.ui.model.Filter, shell.bo.IBizPropertyInfo> = new Map<any, any>();

                            for (let i: number = 0, l: number = aCols.length; i < l; i++) {
                                let oCol: any = aCols[i],
                                    oFilter: sap.ui.model.Filter;
                                oMenu = oCol.getMenu();
                                try {
                                    oFilter = oCol._getFilter();
                                    if (oCol._bMenuIsColumnMenu) {
                                        oMenu._setFilterState(sap.ui.core.ValueState.None);
                                    }
                                } catch (e) {
                                    if (oCol._bMenuIsColumnMenu) {
                                        oMenu._setFilterState(sap.ui.core.ValueState.Error);
                                    }
                                    continue;
                                }
                                if (oFilter) {
                                    let propertyInfo: shell.bo.IBizPropertyInfo = aCols[i].getPropertyInfo();
                                    if (!ibas.objects.isNull(propertyInfo)) {
                                        if (oFilter.getOperator() === sap.ui.model.FilterOperator.Contains || oFilter.getOperator() === sap.ui.model.FilterOperator.EQ) {
                                            if (propertyInfo.values.length > 0) {
                                                asyncFilters.set(oFilter, ibas.objects.clone(propertyInfo));
                                            } else if (!ibas.strings.isEmpty(propertyInfo.linkedObject)) {
                                                asyncFilters.set(oFilter, ibas.objects.clone(propertyInfo));
                                            } else if ((<any>oCol.getTemplate()).getDataInfo instanceof Function && (<any>oCol.getTemplate()).getDataInfo()) {
                                                let dataInfo: repository.IDataInfo = (<any>oCol.getTemplate()).getDataInfo();
                                                if (dataInfo && dataInfo?.key && dataInfo?.text && !ibas.strings.equalsIgnoreCase(dataInfo.key, dataInfo.text)) {
                                                    // {"type":"Criteria","BusinessObject":"CC_AC_ACCOUNT.Code:Name"}
                                                    let builder: ibas.StringBuilder = new ibas.StringBuilder();
                                                    builder.append("{");
                                                    builder.append('"type": ');
                                                    builder.append('"');
                                                    builder.append("Criteria");
                                                    builder.append('"');
                                                    builder.append(",");
                                                    builder.append('"BusinessObject": ');
                                                    builder.append('"');
                                                    builder.append(ibas.businessobjects.code(<any>dataInfo.type));
                                                    builder.append(".");
                                                    builder.append(dataInfo.key);
                                                    builder.append(":");
                                                    builder.append(dataInfo.text);
                                                    builder.append('"');
                                                    builder.append("}");
                                                    propertyInfo = ibas.objects.clone(propertyInfo);
                                                    propertyInfo.linkedObject = builder.toString();
                                                    asyncFilters.set(oFilter, propertyInfo);
                                                }
                                            }
                                        }
                                    }
                                    aFilters.push(oFilter);
                                }
                            }
                            if (asyncFilters.size > 0) {
                                // 查询对象的可选值
                                ibas.queues.execute(
                                    ibas.arrays.create(asyncFilters.keys()),
                                    (oFilter, next) => {
                                        if (!isCurrent()) {
                                            next();
                                            return;
                                        }
                                        let propertyInfo: shell.bo.IBizPropertyInfo = asyncFilters.get(oFilter);
                                        try {
                                            let linkedInfo: { property: string; criteria: ibas.ICriteria } = factories.properties.linkedObject(propertyInfo.linkedObject);
                                            if (
                                                linkedInfo &&
                                                !ibas.strings.isWith(linkedInfo.criteria?.businessObject, undefined, "_RA_RPTRESULT") &&
                                                linkedInfo.property?.indexOf(":") > 0
                                            ) {
                                                let filterValue: string = oFilter.getValue1();
                                                factories.properties.fetchLinkedObjects(linkedInfo, filterValue, (results) => {
                                                    if (results instanceof Array) {
                                                        for (let item of results) {
                                                            propertyInfo.values.push({
                                                                value: String(item.key),
                                                                description: String(item.text),
                                                                default: undefined
                                                            });
                                                        }
                                                    }
                                                    next();
                                                });
                                            } else {
                                                next();
                                            }
                                        } catch (error) {
                                            next();
                                        }
                                    },
                                    (error) => {
                                        if (!isCurrent() || oTable.getBinding("rows") !== binding) {
                                            return;
                                        }
                                        if (!(error instanceof Error)) {
                                            for (let i: number = 0; i < aFilters.length; i++) {
                                                let oFilter: sap.ui.model.Filter = aFilters[i];
                                                let filterValue: string = oFilter.getValue1();
                                                let propertyInfo: shell.bo.IBizPropertyInfo = asyncFilters.get(oFilter);
                                                if (!ibas.objects.isNull(propertyInfo)) {
                                                    if (propertyInfo.values.length > 0) {
                                                        oFilter = new sap.ui.model.Filter({
                                                            path: oFilter.getPath(),
                                                            operator: oFilter.getOperator(),
                                                            value1: filterValue,
                                                            test: (sKeyValue: any) => {
                                                                let ptyValue: shell.bo.IBizPropertyValue = propertyInfo.values.find(
                                                                    (c) =>
                                                                        (oFilter.isCaseSensitive() !== false && ibas.strings.equalsIgnoreCase(c.value, sKeyValue)) ||
                                                                        (oFilter.isCaseSensitive() === false && ibas.strings.equals(c.value, sKeyValue))
                                                                );
                                                                if (!ibas.strings.isEmpty(ptyValue?.description)) {
                                                                    if (oFilter.getOperator() === sap.ui.model.FilterOperator.Contains) {
                                                                        return ptyValue.description.includes(filterValue);
                                                                    } else if (oFilter.getOperator() === sap.ui.model.FilterOperator.EQ) {
                                                                        return ptyValue.description === filterValue;
                                                                    }
                                                                }
                                                                return false;
                                                            }
                                                        });
                                                    } else if (
                                                        ibas.strings.equalsIgnoreCase(propertyInfo.dataType, "NUMERIC") &&
                                                        !ibas.strings.isEmpty(propertyInfo.linkedObject)
                                                    ) {
                                                        if (oFilter.getOperator() === sap.ui.model.FilterOperator.Contains) {
                                                            oFilter = new sap.ui.model.Filter({
                                                                path: oFilter.getPath(),
                                                                operator: sap.ui.model.FilterOperator.EQ,
                                                                value1: filterValue
                                                            });
                                                        }
                                                    }
                                                    // 替换原过滤器
                                                    aFilters[i] = oFilter;
                                                }
                                            }
                                        }
                                        binding.filter(aFilters, sap.ui.model.FilterType.Control);
                                        this._updateIcons();
                                    }
                                );
                            } else {
                                binding.filter(aFilters, sap.ui.model.FilterType.Control);
                                this._updateIcons();
                            }
                        }
                    }
                    return this;
                },
                ofCell(oCell: any): any {
                    return (<any>sap.ui.table.Column).ofCell.apply(this, arguments);
                },
                /** 重构设置 */
                applySettings(this: DataColumn, mSettings: any): DataColumn {
                    if (
                        mSettings.template instanceof m.Input ||
                        mSettings.template instanceof m.Select ||
                        mSettings.template instanceof m.DatePicker ||
                        mSettings.template instanceof m.DateTimePicker
                    ) {
                        if (mSettings.template.hasListeners("valuePaste") === false) {
                            mSettings.template.attachValuePaste(undefined, function (event: sap.ui.base.Event): void {
                                let source: any = <any>event.getSource();
                                let data: any = event.getParameter("data");
                                if (typeof data === "string" && /[\r\n]/.test(data)) {
                                    const values = data.replace(/\r\n?/g, "\n").replace(/^\n+|\n+$/g, "");
                                    if (values) {
                                        sap.extension.tables.fillingCellsData(source, values);
                                    }
                                    // 不执行后续事件
                                    event.preventDefault();
                                    event.cancelBubble();
                                }
                            });
                        }
                    }
                    Column.prototype.applySettings.apply(this, arguments);
                    return this;
                }
            });
            /**
             * 表格树
             */
            sap.ui.table.TreeTable.extend("sap.extension.table.TreeTable", {
                metadata: {
                    properties: {
                        /** 行选择 */
                        selectionBehavior: { type: "string", defaultValue: sap.ui.table.SelectionBehavior.Row },
                        /** 选择方式 */
                        chooseType: { type: "int", defaultValue: ibas.emChooseType.MULTIPLE }
                    },
                    events: {
                        nextDataSet: {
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
                 * 获取选择类型
                 */
                getChooseType(this: TreeTable): ibas.emChooseType {
                    return this.getProperty("chooseType");
                },
                applySettings: applyTableSettings,
                setChooseType,
                setEnableSelectAll,
                /**
                 * 获取选择的数据
                 */
                getSelecteds<T>(this: TreeTable): ibas.IList<T> {
                    let selecteds: ibas.IList<T> = new ibas.ArrayList<T>();
                    for (let item of this.getSelectedIndices()) {
                        let object: any = this.getContextByIndex(item)?.getObject();
                        if (!ibas.objects.isNull(object)) {
                            selecteds.push(object);
                        }
                    }
                    return selecteds;
                },
                /**
                 * 获取未选择的数据
                 */
                getUnSelecteds<T>(this: TreeTable): ibas.IList<T> {
                    let selecteds: ibas.IList<T> = new ibas.ArrayList<T>();
                    let index: number = 0;
                    let context: sap.ui.model.Context = this.getContextByIndex(index);
                    while (!ibas.objects.isNull(context)) {
                        let object: any = context.getObject();
                        if (!ibas.objects.isNull(object)) {
                            selecteds.push(object);
                        }
                        context = this.getContextByIndex(++index);
                    }
                    for (let item of this.getSelectedIndices()) {
                        let object: any = this.getContextByIndex(item)?.getObject();
                        if (!ibas.objects.isNull(object)) {
                            selecteds.remove(object);
                        }
                    }
                    return selecteds;
                },
                /**
                 * 导出内容
                 */
                toDataTable(this: TreeTable, onlySelected?: boolean): ibas.DataTable {
                    return exportTable(this, onlySelected);
                },
                init(this: TreeTable): void {
                    // 基类初始化
                    (<any>sap.ui.table.TreeTable.prototype).init.apply(this, arguments);
                    attachNextDataSet(this);
                    attachCellSelection(this);
                },
                _findAndfireCellEvent: fireCellEvent,
                ...selectionMethods
            });

            /**
             * 数据树表格
             */
            TreeTable.extend("sap.extension.table.DataTreeTable", {
                metadata: {
                    properties: {
                        /** 数据信息 */
                        dataInfo: { type: "any" },
                        /** 属性过滤器 */
                        propertyFilter: { type: "function" }
                    },
                    events: {
                        updatePropertyColumns: {
                            parameters: {
                                boInfo: {
                                    type: "any"
                                }
                            }
                        }
                    }
                },
                renderer: {},
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: DataTreeTable): { code: string; name?: string } | string | Function | shell.bo.IBizObjectInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: DataTreeTable, value: { code: string; name?: string } | string | Function | shell.bo.IBizObjectInfo): DataTreeTable {
                    repositories.latestRequest(this);
                    return this.setProperty("dataInfo", value);
                },
                /**
                 * 获取属性过滤器
                 */
                getPropertyFilter(): Function {
                    return this.getProperty("propertyFilter");
                },
                /**
                 * 设置属性过滤器
                 * @param value 过滤器
                 */
                setPropertyFilter(value: (property: shell.bo.IBizPropertyInfo) => boolean): DataTreeTable {
                    return this.setProperty("propertyFilter", value);
                },
                /** 重构设置 */
                applySettings(this: DataTreeTable, mSettings: any): DataTreeTable {
                    TreeTable.prototype.applySettings.apply(this, arguments);
                    // 根据绑定对象刷新列
                    if (mSettings?.dataInfo) {
                        this.updatePropertyColumns();
                    }
                    return this;
                },
                updatePropertyColumns(this: DataTreeTable, boInfo: shell.bo.IBizObjectInfo): void {
                    const isCurrent = repositories.latestRequest(this);
                    if (ibas.objects.isNull(boInfo)) {
                        let dataInfo: any = this.getDataInfo();
                        if (typeof dataInfo === "string") {
                            dataInfo = {
                                code: dataInfo
                            };
                        } else if (typeof dataInfo === "function") {
                            dataInfo = {
                                code: dataInfo.BUSINESS_OBJECT_CODE,
                                name: ibas.objects.nameOf(dataInfo)
                            };
                        }
                        if (dataInfo && typeof dataInfo === "object") {
                            if (dataInfo.properties instanceof Array) {
                                this.updatePropertyColumns(dataInfo);
                            } else {
                                let info: { code: string; name?: string } = dataInfo;
                                let boRepository: shell.bo.IBORepositoryShell = ibas.boFactory.create(shell.bo.BO_REPOSITORY_SHELL);
                                boRepository.fetchBizObjectInfo({
                                    user: ibas.variablesManager.getValue(ibas.VARIABLE_NAME_USER_CODE),
                                    boCode: ibas.config.applyVariables(info.code),
                                    boName: info.name,
                                    onCompleted: (opRslt) => {
                                        if (!isCurrent()) {
                                            return;
                                        }
                                        if (opRslt.resultCode !== 0) {
                                            ibas.logger.log(new Error(opRslt.message));
                                        } else if (opRslt.resultObjects.length > 0) {
                                            this.updatePropertyColumns(opRslt.resultObjects.firstOrDefault());
                                            // 已加载数据，则重置
                                            let model: any = this.getModel();
                                            if (model !== undefined) {
                                                this.setModel(undefined);
                                                this.setModel(model);
                                            }
                                        }
                                    }
                                });
                            }
                        }
                    } else {
                        propertyColumns.call(this, boInfo);
                    }
                }
            });
        }
    }
}
