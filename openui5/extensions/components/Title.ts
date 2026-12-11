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
             * 标题
             */
            sap.m.Title.extend("sap.extension.m.Title", {
                metadata: {
                    properties: {
                        /** 绑定值 */
                        bindingValue: { type: "string", defaultValue: null },
                    },
                    events: {}
                },
                renderer: {
                },
                /**
                 * 获取绑定值
                 */
                getBindingValue(this: Title): string {
                    return this.getProperty("bindingValue");
                },
                /**
                 * 设置绑定值
                 * @param value 值
                 */
                setBindingValue(this: Title, value: string): Title {
                    sap.m.Title.prototype.setText.apply(this, arguments);
                    this.setProperty("bindingValue", value);
                    return this;
                },
                /**
                 * 设置值
                 * @param value 值
                 */
                setText(this: Title, value: string): Title {
                    return sap.m.Title.prototype.setText.apply(this, arguments);
                },
                /** 重写绑定 */
                bindProperty(this: Title, sName: string, oBindingInfo: any): Title {
                    managedobjects.checkBinding.apply(this, arguments);
                    sap.m.Title.prototype.bindProperty.apply(this, arguments);
                    return this;
                }
            });
            /**
             * 业务仓库数据-标题
             */
            Title.extend("sap.extension.m.RepositoryTitle", {
                metadata: {
                    properties: {
                        /** 业务仓库 */
                        repository: { type: "any" },
                        /** 数据信息 */
                        dataInfo: { type: "any" }
                    },
                    events: {}
                },
                renderer: {},
                /**
                 * 获取业务仓库实例
                 */
                getRepository(this: RepositoryTitle): ibas.BORepositoryApplication {
                    return this.getProperty("repository");
                },
                /**
                 * 设置业务仓库
                 * @param value 业务仓库实例；业务仓库名称
                 */
                setRepository(this: RepositoryTitle, value: ibas.BORepositoryApplication | string): RepositoryTitle {
                    return this.setProperty("repository", repositories.repository(value));
                },
                /**
                 * 获取数据信息
                 */
                getDataInfo(this: RepositoryTitle): repository.IDataInfo {
                    return this.getProperty("dataInfo");
                },
                /**
                 * 设置数据信息
                 * @param value 数据信息
                 */
                setDataInfo(this: RepositoryTitle, value: repository.IDataInfo | any): RepositoryTitle {
                    return this.setProperty("dataInfo", repositories.dataInfo(value));
                },
                /**
                 * 设置选中值
                 * @param value 值
                 */
                setBindingValue(this: RepositoryTitle, value: string): RepositoryTitle {
                    if (this.getBindingValue() !== value) {
                        repositories.latestRequest(this);
                        this.destroyTooltip();
                        Title.prototype.setBindingValue.apply(this, arguments);
                        if (!ibas.strings.isEmpty(value)) {
                            this.describeValue(value);
                        }
                    }
                    return this;
                },
                describeValue(this: RepositoryTitle, value: string): void {
                    const isCurrent = repositories.latestRequest(this);
                    const bindingKey = String(value);
                    const boRepository = this.getRepository();
                    const dataInfo = this.getDataInfo();
                    if (!dataInfo) {
                        return;
                    }
                    let criteria: ibas.ICriteria = new ibas.Criteria();
                    criteria.noChilds = true;
                    for (let item of String(value).split(ibas.DATA_SEPARATOR)) {
                        if (ibas.strings.isEmpty(item)) {
                            continue;
                        }
                        let condition: ibas.ICondition = criteria.conditions.create();
                        condition.alias = dataInfo.key;
                        condition.value = item;
                        if (criteria.conditions.length > 1) {
                            condition.relationship = ibas.emConditionRelationship.OR;
                        }
                    }
                    if (criteria.conditions.length === 0) {
                        return;
                    }
                    repository.batchFetch(boRepository, dataInfo, criteria, (values) => {
                        if (!isCurrent() || this.getBindingValue() !== bindingKey || this.getRepository() !== boRepository || this.getDataInfo() !== dataInfo) {
                            return;
                        }
                        if (values instanceof Error) {
                            ibas.logger.log(values);
                        } else {
                            let keyBudilder: ibas.StringBuilder = new ibas.StringBuilder();
                            keyBudilder.map(null, "");
                            keyBudilder.map(undefined, "");
                            let textBudilder: ibas.StringBuilder = new ibas.StringBuilder();
                            textBudilder.map(null, "");
                            textBudilder.map(undefined, "");
                            for (let item of values) {
                                if (keyBudilder.length > 0) {
                                    keyBudilder.append(ibas.DATA_SEPARATOR);
                                }
                                if (textBudilder.length > 0) {
                                    textBudilder.append(ibas.DATA_SEPARATOR);
                                    textBudilder.append(" ");
                                }
                                keyBudilder.append(item.key);
                                textBudilder.append(item.text);
                            }
                            this.setText(textBudilder.toString());
                            this.setTooltip(ibas.strings.format("{0} - {1}", keyBudilder.toString(), textBudilder.toString()));
                        }
                    });
                }
            });
        }
    }
}
