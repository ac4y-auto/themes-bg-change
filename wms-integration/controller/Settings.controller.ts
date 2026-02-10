import Controller from "sap/ui/core/mvc/Controller";
import Component from "../Component";
import JSONModel from "sap/ui/model/json/JSONModel";
import MessageBox from "sap/m/MessageBox";
import MessageToast from "sap/m/MessageToast";
import BarcodeScanner from "sap/ndc/BarcodeScanner";
import Router from "sap/f/routing/Router";
import { DeviceSettings, DeviceSettingsFontSize } from "../model/ScannerSettings";
import Event from "sap/ui/base/Event";
import InputBase from "sap/m/InputBase";
import { Action as MessageBoxAction } from "sap/m/MessageBox";
import Input from "sap/m/Input";
import Log from "sap/base/Log";
import VirtualThemeManager from "../m/VirtualThemeManager";
/**
 * @namespace ntt.wms.controller
 */
export default class Settings extends Controller {

    private oSettingsData: any;

    public async onInit() {
        try {
            this.getView()?.setBusyIndicatorDelay(0);
            this.getView()?.setBusy(true);

            const oBarcodeModel = BarcodeScanner.getStatusModel().getData();

            let oRouter = (this.getOwnerComponent() as Component).getRouter() as Router;
            oRouter.getRoute("RouteSettings")?.attachPatternMatched(this.onObjectMatched, this);


        }
        catch (err: any) {
            MessageBox.error(err.message);
        }
        finally {
            this.getView()?.setBusy(false);
        }
    }

    public async onObjectMatched(oEvent: Event) {
        try {
            this.getView()?.setBusyIndicatorDelay(0).setBusy(true);

            let _scannerOptions = (this.getOwnerComponent() as Component).getDeviceSettings();

            let oThemeManager = VirtualThemeManager.getInstance();

            let oModel = new JSONModel({
                virtualThemes: oThemeManager.getThemes(),
                virtualThemeKey: oThemeManager.getActiveThemeKey() || "normal",
                printerServer: _scannerOptions.printerServer,
                scanAPIInfo: '',
                bluetoothBarcodeScannerStatus: false,
                logLevel: _scannerOptions.logLevel,
                disableKeyboardOnMobile: _scannerOptions.disableKeyboardOnMobile,
                enableBluetoothScanner: _scannerOptions.enableBluetoothScanner,
                enableCameraScanner: _scannerOptions.enableCameraScanner,
                handleFocusedElement: _scannerOptions.handleFocusedElement,
                triggerOneTime: _scannerOptions.triggerOneTime,
                replaceGS1Separator: _scannerOptions.replaceGS1Separator,
                fontSize: _scannerOptions.fontSize,
                batchRequests: _scannerOptions.batchRequests || false,

                GS1FunctionKey: _scannerOptions.GS1FunctionKey,
                GS1FunctionKeyItems: [
                    {
                        "keyId": "altKey",
                        "keyName": "alt"
                    },
                    {
                        "keyId": "ctrlKey",
                        "keyName": "ctrl"
                    }
                ],
                GS1Code: _scannerOptions.GS1Code,
                GS1ReplacementCharacter: _scannerOptions.GS1ReplacementCharacter,
                scanningMode: _scannerOptions.scanningMode,
                scanningModeItems: [
                    {
                        "modeId": "TimeInterval",
                        "modeName": "Időintervallum"
                    },
                    {
                        "modeId": "PrefixSuffix",
                        "modeName": "Előtag Utótag"
                    }
                ],
                intervalForDetection: _scannerOptions.intervalForDetection,
                prefix: _scannerOptions.prefix,
                suffix: _scannerOptions.suffix,
                maxPrefixSuffixScanningTime: _scannerOptions.maxPrefixSuffixScanningTime
            }, true)

            oModel.setDefaultBindingMode("TwoWay");

            this.getView()?.setModel(oModel);
        }
        catch (err: any) {
            MessageBox.error(err.message, {});
        }
        finally {
            this.getView()?.setBusy(false);
        }
    }

    private async onCheckPrinterServer(oEvent: Event) {
        try {
            this.getView()?.setBusy(true);
            let oSrc = oEvent.getSource() as Input;
            let oModel = this.getView()?.getModel() as JSONModel;
            oModel.setProperty("/printerServer", oSrc.getValue());

            this.updateBluetoothScannerSettings(oEvent);

            await (this.getOwnerComponent() as Component).checkPrinterServer();

            MessageBox.success("OK", {});
        }
        catch (err: any) {
            MessageBox.error(err.message, {});
        }
        finally {
            this.getView()?.setBusy(false);
        }
    }

    private updateBluetoothScannerSettings(oEvent: Event) {
        try {
            this.getView()?.setBusyIndicatorDelay(0).setBusy(true);

            let oSrc = oEvent.getSource() as InputBase;
            let oModel = this.getView()?.getModel() as JSONModel;
            let _scannerOptions = oModel.getData();

            let _s: DeviceSettings = {
                logLevel: _scannerOptions.logLevel,
                printerServer: _scannerOptions.printerServer,
                enableBluetoothScanner: _scannerOptions.enableBluetoothScanner,
                enableCameraScanner: _scannerOptions.enableCameraScanner,
                disableKeyboardOnMobile: _scannerOptions.disableKeyboardOnMobile,
                handleFocusedElement: _scannerOptions.handleFocusedElement,
                triggerOneTime: _scannerOptions.triggerOneTime,
                replaceGS1Separator: _scannerOptions.replaceGS1Separator,
                GS1FunctionKey: _scannerOptions.GS1FunctionKey,
                GS1Code: _scannerOptions.GS1Code,
                GS1ReplacementCharacter: _scannerOptions.GS1ReplacementCharacter,
                scanningMode: _scannerOptions.scanningMode,
                intervalForDetection: parseInt(_scannerOptions.intervalForDetection) || 50,
                prefix: _scannerOptions.prefix,
                suffix: _scannerOptions.suffix,
                maxPrefixSuffixScanningTime: parseInt(_scannerOptions.maxPrefixSuffixScanningTime) || 5000,
                fontSize: _scannerOptions.fontSize,
                batchRequests: _scannerOptions.batchRequests || false
            };

            (window as any)["ntt_disableKeyboardOnMobile"] = _scannerOptions.disableKeyboardOnMobile;

            localStorage.setItem("scannerSettings", JSON.stringify(_s));

            if (oSrc?.getName() == "enableCameraScanner") {
                MessageBox.confirm("A beállítás érvényesítéséhez újra kell tölteni az oldalt!\r\nÚjra tölti most az oldalt?", {
                    onClose: (oAction: MessageBoxAction) => {
                        if (oAction == MessageBoxAction.OK) {
                            window.location.hash = "";
                            window.location.reload();
                        }
                    }
                })
            }

            if (oSrc?.getName() == "fontSize") {
                if (_s.fontSize == DeviceSettingsFontSize.Big)
                    document.body.classList.add("ntt-WMSFontSize-Big");
                else
                    document.body.classList.remove("ntt-WMSFontSize-Big");
            }

            if (oSrc?.getName() == "logLevel") {
                (Log as any).setLevel(_s.logLevel);
            }
        }
        catch (err: any) {
            MessageBox.error(err.message, {});
        }
        finally {
            this.getView()?.setBusy(false);
        }

    }

    private onSettingsChange(): void {
        (this.getOwnerComponent() as Component).setCookie("settingsData", JSON.stringify(this.oSettingsData), 300);
    }

    private onVirtualThemeChange(oEvent: Event): void {
        const sKey = (oEvent.getParameter("selectedItem") as any)?.getKey();
        if (sKey) {
            const oManager = VirtualThemeManager.getInstance();
            oManager.switchTheme(sKey);
            const oDef = oManager.getThemeDefinition(sKey);
            MessageToast.show(`Téma: ${oDef?.label || sKey}`);

            const oModel = this.getView()?.getModel() as JSONModel;
            oModel?.setProperty("/virtualThemeKey", sKey);
        }
    }

    private onThemeNormal(): void { this._applyVirtualTheme("normal"); }
    private onThemeWarning(): void { this._applyVirtualTheme("warning"); }
    private onThemeAlarm(): void { this._applyVirtualTheme("alarm"); }
    private onThemeNightShift(): void { this._applyVirtualTheme("nightshift"); }

    private _applyVirtualTheme(sKey: string): void {
        const oManager = VirtualThemeManager.getInstance();
        oManager.switchTheme(sKey);
        const oDef = oManager.getThemeDefinition(sKey);
        MessageToast.show(`Téma: ${oDef?.label || sKey}`);

        const oModel = this.getView()?.getModel() as JSONModel;
        oModel?.setProperty("/virtualThemeKey", sKey);
    }

    private onNavBack(): void {
        (this.getOwnerComponent() as Component)?.getRouter().navTo("RouteMain");
    }
}