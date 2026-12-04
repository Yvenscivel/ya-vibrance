// SPDX-License-Identifier: GPL-3.0-or-later
// YA Vibrance: screen color adjustments from Quick Settings (saturation,
// contrast, brightness and gamma), similar to the AMD software on Windows.
// Unlike the accessibility magnifier color effects, saturation can go above
// normal, and gamma deepens mid tones without crushing dark details.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';
import {QuickMenuToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Extension, gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

const EFFECT_NAME = 'ya-vibrance-color';
const ICON_NAME = 'color-select-symbolic';

// Shell.Screenshot methods that paint the stage. Each one paints
// synchronously inside the call, so the effect is switched off only for that
// paint and no frame without it ever reaches the screen.
const STAGE_CAPTURE_METHODS = [
    'screenshot',
    'screenshot_area',
    'screenshot_stage_to_content',
    'pick_color',
];

// One entry per adjustment: settings key, label, range, neutral value
// (no change), recommended value used by "reset", and how to show it.
// Labels are functions so they are translated at runtime.
const ADJUSTMENTS = [
    {
        key: 'saturation', label: () => _('Saturation'),
        min: 1.0, max: 2.0, neutral: 1.0, recommended: 1.3,
        format: v => `${Math.round(v * 100)}%`,
    },
    {
        key: 'contrast', label: () => _('Contrast'),
        min: 0.8, max: 1.4, neutral: 1.0, recommended: 1.0,
        format: v => `${Math.round(v * 100)}%`,
    },
    {
        key: 'brightness', label: () => _('Brightness'),
        min: -0.2, max: 0.2, neutral: 0.0, recommended: 0.0,
        format: v => {
            const percent = Math.round(v * 100);
            return percent > 0 ? `+${percent}%` : `${percent}%`;
        },
    },
    {
        key: 'gamma', label: () => _('Gamma'),
        min: 0.7, max: 1.5, neutral: 1.0, recommended: 1.0,
        format: v => v.toFixed(2),
    },
];

const SHADER_DECLARATIONS = `
uniform float saturation;
uniform float contrast;
uniform float brightness;
uniform float gamma_value;
`;

// Colors arrive premultiplied by alpha: unpremultiply, adjust, premultiply.
const SHADER_CODE = `
float alpha = cogl_color_out.a;
if (alpha > 0.0) {
    vec3 color = cogl_color_out.rgb / alpha;
    color = color + brightness;
    color = (color - 0.5) * contrast + 0.5;
    color = clamp(color, 0.0, 1.0);
    color = pow(color, vec3(gamma_value));
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = clamp(mix(vec3(luma), color, saturation), 0.0, 1.0);
    cogl_color_out.rgb = color * alpha;
}
`;

const UNIFORM_NAMES = {
    saturation: 'saturation',
    contrast: 'contrast',
    brightness: 'brightness',
    gamma: 'gamma_value',
};

const ColorEffect = GObject.registerClass(
class ColorEffect extends Shell.GLSLEffect {
    _init() {
        super._init();
        this._locations = {};
        for (const [key, uniform] of Object.entries(UNIFORM_NAMES))
            this._locations[key] = this.get_uniform_location(uniform);
    }

    vfunc_build_pipeline() {
        this.add_glsl_snippet(Cogl.SnippetHook.FRAGMENT,
            SHADER_DECLARATIONS, SHADER_CODE, false);
    }

    setValues(values) {
        for (const [key, location] of Object.entries(this._locations))
            this.set_uniform_float(location, 1, [values[key]]);
        this.queue_repaint();
    }
});

function roundValue(value) {
    return Math.round(value * 100) / 100;
}

const AdjustmentItem = GObject.registerClass(
class AdjustmentItem extends PopupMenu.PopupBaseMenuItem {
    _init(settings, adjustment) {
        super._init({activate: false});

        this._settings = settings;
        this._adjustment = adjustment;

        const nameLabel = new St.Label({
            text: adjustment.label(),
            y_align: Clutter.ActorAlign.CENTER,
            style: 'min-width: 5.5em;',
        });
        this._slider = new Slider(this._toSlider(settings.get_double(adjustment.key)));
        this._slider.x_expand = true;
        this._valueLabel = new St.Label({
            y_align: Clutter.ActorAlign.CENTER,
            style: 'min-width: 3.5em; text-align: right;',
        });

        this.add_child(nameLabel);
        this.add_child(this._slider);
        this.add_child(this._valueLabel);

        this._slider.connect('notify::value', () => {
            const value = this._fromSlider(this._slider.value);
            if (value !== settings.get_double(adjustment.key))
                settings.set_double(adjustment.key, value);
        });

        this._changedId = settings.connect(`changed::${adjustment.key}`,
            () => this._sync());
        this._sync();
    }

    _toSlider(value) {
        const {min, max} = this._adjustment;
        return (value - min) / (max - min);
    }

    _fromSlider(sliderValue) {
        const {min, max, neutral} = this._adjustment;
        let value = roundValue(min + sliderValue * (max - min));
        // Snap to the neutral value so "no change" is easy to hit.
        if (Math.abs(value - neutral) < 0.02)
            value = neutral;
        return value;
    }

    _sync() {
        const value = this._settings.get_double(this._adjustment.key);
        this._valueLabel.text = this._adjustment.format(value);

        const sliderValue = this._toSlider(value);
        if (Math.abs(this._slider.value - sliderValue) > 0.005)
            this._slider.value = sliderValue;
    }

    destroy() {
        if (this._changedId) {
            this._settings.disconnect(this._changedId);
            this._changedId = 0;
        }
        super.destroy();
    }
});

const VibranceToggle = GObject.registerClass(
class VibranceToggle extends QuickMenuToggle {
    _init(settings) {
        super._init({
            title: _('Screen Color'),
            iconName: ICON_NAME,
            toggleMode: true,
        });

        this._settings = settings;
        this._settings.bind('enabled', this, 'checked', Gio.SettingsBindFlags.DEFAULT);

        this.menu.setHeader(ICON_NAME, _('Screen Color'),
            _('Applied while the toggle is on'));

        for (const adjustment of ADJUSTMENTS)
            this.menu.addMenuItem(new AdjustmentItem(settings, adjustment));

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction(_('Restore Recommended'), () => {
            for (const {key, recommended} of ADJUSTMENTS)
                this._settings.set_double(key, recommended);
        });

        this._changedId = this._settings.connect('changed', () => this._syncSubtitle());
        this._syncSubtitle();
    }

    _syncSubtitle() {
        const saturation = ADJUSTMENTS[0];
        this.subtitle = `${saturation.label()} ${saturation.format(this._settings.get_double(saturation.key))}`;
    }

    destroy() {
        if (this._changedId) {
            this._settings.disconnect(this._changedId);
            this._changedId = 0;
        }
        super.destroy();
    }
});

const VibranceIndicator = GObject.registerClass(
class VibranceIndicator extends SystemIndicator {
    _init(settings) {
        super._init();

        // Small icon in the top bar while the adjustments are on.
        this._icon = this._addIndicator();
        this._icon.icon_name = ICON_NAME;
        settings.bind('enabled', this._icon, 'visible', Gio.SettingsBindFlags.GET);

        this.quickSettingsItems.push(new VibranceToggle(settings));
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

export default class YaVibranceExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._effect = null;

        this._indicator = new VibranceIndicator(this._settings);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);

        this._patchScreenshots();

        this._settingsChangedId = this._settings.connect('changed', () => this._sync());
        this._sync();
    }

    disable() {
        this._settings.disconnect(this._settingsChangedId);
        this._removeEffect();
        this._unpatchScreenshots();

        this._indicator.destroy();
        this._indicator = null;
        this._settings = null;
    }

    _sync() {
        const values = {};
        for (const {key} of ADJUSTMENTS)
            values[key] = this._settings.get_double(key);

        const changesSomething = ADJUSTMENTS.some(
            ({key, neutral}) => Math.abs(values[key] - neutral) > 0.001);

        // With everything neutral, skip the extra render pass entirely.
        if (this._settings.get_boolean('enabled') && changesSomething)
            this._addEffect(values);
        else
            this._removeEffect();
    }

    _addEffect(values) {
        if (!this._effect) {
            this._effect = new ColorEffect();
            // On the stage, not on uiGroup. An offscreen effect sizes its
            // buffer from the actor's paint volume. uiGroup's paint volume
            // changes whenever anything reaches past the screen edges (a
            // window being dragged, shadows, the dock, popups), so the buffer
            // was reallocated and moved again and again: the whole screen
            // jittered and stuttered. The stage has no paint volume, so its
            // buffer always matches the screen exactly.
            global.stage.add_effect_with_name(EFFECT_NAME, this._effect);
            // A fullscreen window (video, game, browser in F11) is otherwise
            // scanned out straight to its monitor, skipping the compositor and
            // so the effect. That made one monitor lose the colors until a
            // modal such as Quick Settings opened, since modals also inhibit
            // direct scanout. The magnifier color effects do the same.
            global.compositor.disable_unredirect();
        }
        this._effect.setValues(values);
    }

    _removeEffect() {
        if (!this._effect)
            return;

        global.compositor.enable_unredirect();
        global.stage.remove_effect(this._effect);
        this._effect = null;
    }

    // Screenshots paint the stage, effect included. The screenshot UI then
    // shows that picture on the stage, where the effect applies a second
    // time, and the saved file carried the effect too. Capture without the
    // effect instead: the preview shows it once, exactly as the live screen,
    // and saved screenshots keep the real colors, like the AMD/NVIDIA panels.
    _patchScreenshots() {
        const proto = Shell.Screenshot.prototype;
        const extension = this;
        this._screenshotPatches = [];

        for (const name of STAGE_CAPTURE_METHODS) {
            const original = proto[name];
            if (typeof original !== 'function')
                continue;

            const patched = function (...args) {
                const effect = extension._effect;
                if (!effect?.enabled)
                    return original.apply(this, args);

                effect.enabled = false;
                try {
                    return original.apply(this, args);
                } finally {
                    effect.enabled = true;
                }
            };
            proto[name] = patched;
            this._screenshotPatches.push({name, original, patched});
        }
    }

    _unpatchScreenshots() {
        const proto = Shell.Screenshot.prototype;
        for (const {name, original, patched} of this._screenshotPatches ?? []) {
            // Leave it alone if someone else wrapped it after us.
            if (proto[name] === patched)
                proto[name] = original;
        }
        this._screenshotPatches = null;
    }
}
