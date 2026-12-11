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
             * 导航控件
             */
            sap.m.Wizard.extend("sap.extension.m.Wizard", {
                metadata: {
                    properties: {},
                    events: {
                        // 导航跳转时触发事件，step参数为跳转的步骤
                        "toStep": {
                            parameters: {
                                items: {
                                    step: sap.m.WizardStep
                                }
                            }
                        }
                    }
                },
                renderer: {
                },
                _handleStepChanged: function (event: any): void {
                    const current = typeof event === "number" ? event : event?.getParameter?.("current");
                    if (!Number.isInteger(current) || current < 1) {
                        return;
                    }
                    const previousIndex = current - 2;
                    const previousStep = this._aStepPath?.[previousIndex];
                    const step = this._getNextStep instanceof Function && previousStep ? this._getNextStep(previousStep, previousIndex) : this.getSteps()[current - 1];
                    if (!(step instanceof sap.m.WizardStep)) {
                        return;
                    }
                    this.goToStep(step, sap.ui.Device.system.desktop === true);
                    // 从标签点击步骤时，event类型为标签的object类型，只有标签点击时触发自定义事件
                    if (typeof event !== "number") {
                        this.fireToStep({ step });
                    }
                },
            });
        }
    }
}
