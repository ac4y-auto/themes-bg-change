# Virtual Theme Manager - WMS Integrációs Útmutató

Ez az útmutató lépésről lépésre leírja, hogyan kell integrálni a futásidejű (on-the-fly) virtuális témaváltást egy meglévő WMS SAPUI5/TypeScript projektbe.

---

## Koncepció: Miért "virtuális" témák?

Az UI5 beépített `Theming.setTheme()` API-ja csak valódi, előre buildelt témákat tud váltani
(pl. `sap_horizon` ↔ `sap_horizon_dark`). Ez viszonylag kevés variációt kínál.

A **virtuális téma** megközelítés erre épít, de kibővíti: egy valódi alap témát kombinál
**CSS custom property patch-ekkel**. A modern SAP témák (Horizon, Fiori 3) CSS változókat
használnak a színekhez (`--sapBrandColor`, `--sapBackgroundColor`, stb.), és ezek futásidőben
felülírhatók a `document.documentElement.style.setProperty()` hívással.

Így egyetlen alap témából tetszőleges számú vizuális variánst hozhatunk létre build lépés nélkül:
- **Normal**: tiszta `sap_horizon`, patch nélkül
- **Branded**: `sap_horizon` + zöld brand színek
- **Warning**: `sap_horizon` + sárga/narancs háttér (figyelmeztető állapot)
- **Alarm**: `sap_horizon_dark` + piros háttér (kritikus riasztás)
- **Night Shift**: tiszta `sap_horizon_dark` (éjszakai műszak)

A kétfázisú váltás (1. patch eltávolítás → 2. alap téma váltás vagy új patch) biztosítja,
hogy ne keveredjenek a korábbi és az új felülírások.

---

## Előfeltételek

- SAPUI5 1.120+ (szükséges a `sap/ui/core/Theming` API-hoz)
- TypeScript alapú UI5 projekt
- `sap_horizon` és `sap_horizon_dark` témák elérhetők (ui5-local.yaml-ban `themelib_sap_horizon`)

---

## 1. VirtualThemeManager.ts bemásolása

### Cél
A témaváltás teljes üzleti logikáját egyetlen, önálló modulba zárjuk. Azért singleton pattern-t használunk,
mert az alkalmazás bármely pontjáról (controller, component, WebSocket handler) ugyanazt az állapotot kell
elérnünk. Ez a modul felelős a CSS custom property-k kezeléséért és az alap UI5 téma váltásáért.
A téma nem perzisztálódik – csak futásidőben él (pl. eseményvezérelt figyelmeztetésekhez).
Önálló modulként könnyen áthordozható más projektekbe is.

**Forrás:** `wms-integration/m/VirtualThemeManager.ts`
**Cél:** `webapp/m/VirtualThemeManager.ts`

Ez az önálló singleton modul tartalmazza:
- A virtuális téma registry-t (6 előre definiált téma)
- A témaváltás logikát (`switchTheme`)
- CSS custom property patching-et
- `Theming.attachApplied` event kezelést az aszinkron base téma váltáshoz
- Nincs localStorage/persistencia – a téma csak a session alatt él

### Testreszabás

A `THEMES` objektumban módosíthatod a meglévő témákat vagy újakat adhatsz hozzá:

```typescript
const THEMES: { [key: string]: VirtualThemeDefinition } = {
    normal:           { base: "sap_horizon",      label: "Normal",         patch: null },
    normal_branded:   { base: "sap_horizon",      label: "Branded",        patch: { "--sapBrandColor": "#1b5e20", ... } },
    warning:          { base: "sap_horizon",      label: "Warning",        patch: { "--sapBackgroundColor": "#fff8e1", ... } },
    alarm:            { base: "sap_horizon_dark",  label: "Alarm",          patch: { "--sapBrandColor": "#ff1744", ... } },
    nightshift:       { base: "sap_horizon_dark",  label: "Night Shift",    patch: null },
    nightshift_dimmed:{ base: "sap_horizon_dark",  label: "Extra Dim",      patch: { "--sapBackgroundColor": "#0a0a0f", ... } },
};
```

Futásidőben is regisztrálhatsz új témát:
```typescript
VirtualThemeManager.register("custom_theme", {
    base: "sap_horizon",
    label: "Custom Theme",
    patch: { "--sapBrandColor": "#ff5722" }
});
```

---

## 2. Component.ts módosítása

### Cél
A Component az UI5 alkalmazás belépési pontja – itt inicializálódik minden. A VirtualThemeManager-t
itt kell életre kelteni, hogy az alkalmazás betöltésekor a singleton készen álljon. Az `applyDefault()`
beállítja a `normal` témát induláskor. A publikus API metódus (`getVirtualThemeManager()`) pedig
kényelmi hozzáférést biztosít bármely controller számára.

### 2.1 Import hozzáadása

Az importok közé add hozzá:

```typescript
import VirtualThemeManager from "./m/VirtualThemeManager";
```

### 2.2 init() metódus bővítése

A `getDeviceSettings()` hívás után, az `initCompany()` elé add hozzá:

```typescript
this.getDeviceSettings();

VirtualThemeManager.getInstance().applyDefault();  // <-- ÚJ SOR

this.initCompany().then( oUser => {
```

Ez inicializálja a singleton-t és beállítja a `normal` alapértelmezett témát.

### 2.3 Publikus API metódus (opcionális)

A Component osztály végéhez adj hozzá egy kényelmi metódust:

```typescript
public getVirtualThemeManager(): VirtualThemeManager {
    return VirtualThemeManager.getInstance();
}
```

---

## 3. Settings.view.xml módosítása

### Cél
A felhasználónak szüksége van egy vizuális felületre a témaváltáshoz. Egy új panelt adunk a meglévő
Settings nézethez, amely két interakciós lehetőséget kínál: (1) egy legördülő lista (`Select`) az
összes elérhető virtuális témával – ez data binding-gel a controller modelljéből kapja az adatokat,
így automatikusan frissül, ha új témát regisztrálunk; (2) gyorsgombok a leggyakoribb témákhoz
(Normal, Warning, Alarm, Night Shift), amelyekkel egyetlen kattintással válthatunk.

Az "Eszköz beállítások" panel UTÁN, a "Szkenner beállítások" panel ELÉ szúrd be az alábbi panelt:

```xml
<Panel id="themeConfigPanel" class="sapUiSmallMargin" expandable="false" width="auto">
    <headerToolbar>
        <OverflowToolbar>
            <Title id="themePanelTitle" text="Téma beállítások"/>
        </OverflowToolbar>
    </headerToolbar>
    <content>
        <VBox>
            <Label text="Virtuális téma" class="sapUiTinyMarginTop"></Label>
            <Select
                id="virtualTheme"
                name="virtualTheme"
                width="100%"
                selectedKey="{/virtualThemeKey}"
                change="onVirtualThemeChange"
                items="{path: '/virtualThemes'}">
                <core:ListItem key="{key}" text="{label}" />
            </Select>
            <HBox class="sapUiSmallMarginTop" renderType="Bare">
                <Button text="Normal" type="Default" press="onThemeNormal" class="sapUiTinyMarginEnd"/>
                <Button text="Warning" type="Attention" press="onThemeWarning" class="sapUiTinyMarginEnd"/>
                <Button text="Alarm" type="Reject" press="onThemeAlarm" class="sapUiTinyMarginEnd"/>
                <Button text="Night" type="Emphasized" press="onThemeNightShift"/>
            </HBox>
        </VBox>
    </content>
</Panel>
```

---

## 4. Settings.controller.ts módosítása

### Cél
A controller köti össze a nézetet (View) az üzleti logikával (VirtualThemeManager). Három dolgot
végzünk itt: (1) a modellt kibővítjük a téma adatokkal, hogy a Select legördülő lista data binding-gel
töltődjön; (2) a `onVirtualThemeChange` event handler reagál a legördülő kiválasztásra és meghívja a
manager `switchTheme()` metódusát; (3) gyorsgomb handlerek biztosítják az egyérintéses témaváltást.
A `MessageToast` visszajelzést ad a felhasználónak, hogy melyik témára váltott.

### 4.1 Importok bővítése

```typescript
import MessageToast from "sap/m/MessageToast";
import VirtualThemeManager from "../m/VirtualThemeManager";
```

### 4.2 onObjectMatched() - modell bővítése

A JSONModel inicializálásába adj hozzá két új property-t az elején:

```typescript
let oThemeManager = VirtualThemeManager.getInstance();

let oModel = new JSONModel({
    virtualThemes: oThemeManager.getThemes(),                    // <-- ÚJ
    virtualThemeKey: oThemeManager.getActiveThemeKey() || "normal", // <-- ÚJ
    printerServer: _scannerOptions.printerServer,
    // ... többi meglévő property ...
}, true)
```

### 4.3 Új event handler metódusok

Az `onNavBack()` metódus elé add hozzá:

```typescript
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
```

---

## 5. Opcionális: WebSocket alapú témaváltás

### Cél
A WMS alkalmazásban gyakori, hogy a szerver oldali események (pl. raktári riasztás, műszakváltás,
kritikus készletszint) vizuálisan is megjelenjenek. A WebSocket integráció lehetővé teszi, hogy
a szerver egy üzenetet küldve automatikusan megváltoztassa a téma színeit – pl. `alarm` témára
váltva piros háttérrel jelezze a kritikus állapotot. Ehhez a meglévő WebSocket handler-be kell
egy extra feltételt beépíteni.

Ha a WMS alkalmazás WebSocket üzeneteket fogad (pl. riasztás), a `Component.ts` `onWebSocketMessage` metódusában:

```typescript
private onWebSocketMessage(oWebsocketEvent: Event) {
    try {
        let oMessage = JSON.parse(oWebsocketEvent.getParameter('data')) as WebSocketMessage;

        // Témaváltás WebSocket üzenet alapján
        if (oMessage.command === "THEME_CHANGE" && oMessage.data?.themeKey) {
            VirtualThemeManager.getInstance().switchTheme(oMessage.data.themeKey);
        }

        PickListDetails.WebSocketHandler(this, oMessage);
    }
    catch (err: any) {
        Log.error("WebSocket Message Error", err.message, "WMS");
    }
}
```

---

## 6. Opcionális: Bármely controllerből hívás

### Cél
A singleton minta legnagyobb előnye, hogy nem kell az egyes controllereket összedrótoznunk.
Bármely képernyőről, bármely controllerből egyetlen import-tal és hívással elérhető a témaváltás.
Ez hasznos, ha pl. egy adott üzleti folyamat képernyőjén (pl. komissiózás) automatikusan
szeretnénk témát váltani egy bizonyos állapot elérésekor.

A `VirtualThemeManager` singleton, tehát bármely controllerből elérhető:

```typescript
import VirtualThemeManager from "../m/VirtualThemeManager";

// Témaváltás
VirtualThemeManager.getInstance().switchTheme("alarm");

// Vagy a Component-en keresztül
(this.getOwnerComponent() as Component).getVirtualThemeManager().switchTheme("warning");
```

---

## Használható CSS változók

A patch-ekben az alábbi SAP CSS custom property-k a legfontosabbak:

| CSS változó | Leírás |
|-------------|--------|
| `--sapBrandColor` | Fő brand szín |
| `--sapBackgroundColor` | Általános háttér |
| `--sapShell_Background` | Shell fejléc háttér |
| `--sapPageHeader_Background` | Oldal fejléc háttér |
| `--sapTile_Background` | Csempe háttér |
| `--sapList_Background` | Lista háttér |
| `--sapButton_Background` | Gomb háttér |
| `--sapButton_Emphasized_Background` | Kiemelt gomb háttér |
| `--sapButton_Reject_Background` | Elutasító gomb háttér |
| `--sapErrorColor` | Hiba szín |
| `--sapContent_LabelColor` | Label szöveg szín |
| `--sapHighlightColor` | Kiemelő szín |

---

## Elérhető alap témák

| Téma ID | Leírás |
|---------|--------|
| `sap_horizon` | Horizon Light (alapértelmezett) |
| `sap_horizon_dark` | Horizon Dark |
| `sap_horizon_hcb` | Horizon High Contrast Black |
| `sap_horizon_hcw` | Horizon High Contrast White |
| `sap_fiori_3` | Fiori 3 Light |
| `sap_fiori_3_dark` | Fiori 3 Dark |

---

## Fájlok összefoglalása

| Fájl | Művelet | Leírás |
|------|---------|--------|
| `webapp/m/VirtualThemeManager.ts` | **ÚJ** | Singleton téma manager modul |
| `webapp/Component.ts` | **MÓDOSÍTÁS** | Import + init() + publikus API |
| `webapp/view/Settings.view.xml` | **MÓDOSÍTÁS** | Új "Téma beállítások" panel |
| `webapp/controller/Settings.controller.ts` | **MÓDOSÍTÁS** | Importok + modell + event handlerek |

---

## Működési elv

1. Az app indulásakor a `Component.init()` hívja a `VirtualThemeManager.applyDefault()` metódust
2. Ez inicializálja a singleton-t és beállítja a `normal` témát
3. Ezután események (WebSocket, felhasználói interakció, üzleti logika) hívják a `switchTheme()` metódust
4. A `switchTheme()` metódus:
   - Eltávolítja a korábbi CSS patch-et
   - Ha az alap téma változik: `Theming.setTheme()` + patch várakoztatás
   - Ha az alap téma nem változik: patch azonnali alkalmazása
5. A `Theming.attachApplied` callback alkalmazza a függőben lévő patch-et
6. A téma NEM perzisztálódik – oldal újratöltéskor visszaáll `normal`-ra (ez szándékos, mert a témaváltás eseményvezérelt figyelmeztetésre szolgál)
