"""Run with python rated_calculator.py. The calculator also embeds in a ttk notebook."""

import json
import math
import os
import tempfile
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, font, messagebox, ttk

from rating_rules import GROUPED_RMSE, OPC_380, SLIDER_STEPS, assess, hundredths, slider_position, slider_value
from recipe import INGREDIENTS


NAMES = {item.key: item.name for item in INGREDIENTS}
COLORS = {
    "Good": ("#115e49", "#e0f3e8"), "Normal": ("#794800", "#fff0c5"),
    "Poor": ("#932f32", "#fae4e3"),
}


class QuantityControl(ttk.Frame):
    def __init__(self, parent, lower, upper, step, initial):
        super().__init__(parent)
        self.text = tk.StringVar(self, value=f"{initial:g}")
        self.thumb = tk.DoubleVar(self, value=slider_position(initial, lower, upper, step))
        last_tick = math.ceil(slider_position(upper, lower, upper, step))

        def drag(position):
            self.text.set(f"{slider_value(position, lower, upper, step):g}")

        def type_value(*_):
            try:
                value = float(self.text.get())
            except ValueError:
                return  # A partially typed number stays in the entry.
            if lower <= value <= upper:
                self.thumb.set(slider_position(value, lower, upper, step))

        self.columnconfigure(0, weight=1)
        self.scale = ttk.Scale(self, from_=0, to=last_tick, variable=self.thumb,
                               command=drag, takefocus=True, length=140)
        self.scale.grid(row=0, column=0, sticky="ew", padx=(0, 12))
        self.entry = ttk.Entry(self, textvariable=self.text, width=9, justify="right")
        self.entry.grid(row=0, column=1, sticky="e")
        self.text.trace_add("write", type_value)


class RatedCalculator(ttk.Frame):
    def __init__(self, parent):
        super().__init__(parent, padding=(18, 12))
        self.reference = dict(OPC_380)
        self.reference_name = tk.StringVar(self, value="OPC 380")
        self.target = tk.StringVar(self, value="40")
        self.tolerance = tk.StringVar(self, value="5")
        self.notice = tk.StringVar(self)
        self.headings = {}
        self.amounts, self.prices, self.emissions = {}, {}, {}
        self.report = None
        self.pending = None
        self.columnconfigure(0, weight=1)
        self._build_inputs()
        self._build_comparison()
        self._build_results()
        watched = [self.age.text, self.target, self.tolerance, *self.prices.values(),
                   *self.emissions.values(), *(control.text for control in self.amounts.values())]
        for variable in watched:
            variable.trace_add("write", self._edited)
        self.refresh()

    def _build_inputs(self):
        heading = ttk.Frame(self)
        heading.grid(row=0, column=0, columnspan=2, sticky="ew", pady=(0, 12))
        heading.columnconfigure(0, weight=1)
        ttk.Label(heading, text="Mix Lab calculator", style="Title.TLabel").grid(sticky="w")
        self.save_button = ttk.Button(heading, text="Save calculation…", command=self.save, style="Save.TButton")
        self.save_button.grid(row=0, column=1)

        tabs = ttk.Notebook(self)
        tabs.grid(row=1, column=0, sticky="nsew", padx=(0, 14))
        ingredients = ttk.Frame(tabs, padding=(12, 8))
        factors = ttk.Frame(tabs, padding=(12, 8))
        tabs.add(ingredients, text="Recipe")
        tabs.add(factors, text="Unit factors")
        ingredients.columnconfigure(1, weight=1)
        for col, title in enumerate(("Ingredient", "Amount (kg/m³)", "Range")):
            ttk.Label(ingredients, text=title).grid(row=0, column=col, sticky="w", padx=3)
        for col, title in enumerate(("Ingredient", "USD / kg", "kg CO₂e / kg")):
            ttk.Label(factors, text=title).grid(row=0, column=col, sticky="w", padx=5)

        for row, item in enumerate(INGREDIENTS, 1):
            key = item.key
            ttk.Label(ingredients, text=item.name).grid(row=row, column=0, sticky="w", padx=3)
            control = QuantityControl(ingredients, item.minimum, item.maximum, SLIDER_STEPS[key], item.example)
            control.grid(row=row, column=1, sticky="ew", padx=(7, 5), pady=2)
            self.amounts[key] = control
            ttk.Label(ingredients, text=f"{item.minimum:g}–{item.maximum:g}").grid(
                row=row, column=2, sticky="w", padx=3)
            ttk.Label(factors, text=item.name).grid(row=row, column=0, sticky="w", padx=5)
            for col, values, default in ((1, self.prices, item.unit_price),
                                         (2, self.emissions, item.unit_carbon)):
                values[key] = tk.StringVar(self, value=str(default))
                ttk.Entry(factors, textvariable=values[key], width=14, justify="right").grid(
                    row=row, column=col, padx=5, pady=2)

        row = len(INGREDIENTS) + 1
        ttk.Label(ingredients, text="Curing age (days)").grid(row=row, column=0, sticky="w", padx=3)
        self.age = QuantityControl(ingredients, 1, 365, 1, 28)
        self.age.grid(row=row, column=1, sticky="ew", padx=(7, 5), pady=2)
        ttk.Label(ingredients, text="1–365").grid(row=row, column=2, sticky="w", padx=3)
        ttk.Label(factors, text="Both mixes use these factors. Leave an unknown factor blank.").grid(
            row=row, column=0, columnspan=3, sticky="w", padx=5, pady=(6, 0))

    def _build_comparison(self):
        box = ttk.LabelFrame(self, text="Compare with", padding=(12, 7))
        box.grid(row=1, column=1, sticky="nsew")
        ttk.Label(box, text="Strength target (MPa)").grid(row=0, column=0, sticky="w")
        ttk.Entry(box, textvariable=self.target, width=10).grid(row=1, column=0, sticky="w")
        ttk.Label(box, text="Leave blank to show strength only.").grid(row=2, column=0, sticky="w", pady=(1, 7))
        ttk.Label(box, text="Cost and carbon tolerance (±%)").grid(row=3, column=0, sticky="w")
        ttk.Entry(box, textvariable=self.tolerance, width=10).grid(row=4, column=0, sticky="w", pady=(0, 8))
        ttk.Separator(box).grid(row=5, column=0, sticky="ew", pady=(2, 8))
        ttk.Label(box, text="Reference mix").grid(row=6, column=0, sticky="w")
        ttk.Label(box, textvariable=self.reference_name, style="Emphasis.TLabel").grid(
            row=7, column=0, sticky="w", pady=(0, 5))
        self.pin_button = ttk.Button(box, text="Use this mix as reference", command=self.pin)
        self.pin_button.grid(row=8, column=0, sticky="ew")
        ttk.Button(box, text="Restore OPC 380", command=self.restore).grid(
            row=9, column=0, sticky="ew", pady=(3, 0))

    def _build_results(self):
        panel = ttk.LabelFrame(self, text="Recipe comparison", padding=(10, 6))
        panel.grid(row=2, column=0, columnspan=2, sticky="ew", pady=(12, 0))
        for col, title in enumerate(("Metric", "This mix", "", "Rating", "Compared against")):
            label = ttk.Label(panel, text=title, style="Emphasis.TLabel")
            if col == 2:
                label.configure(textvariable=self.reference_name)
            label.grid(row=0, column=col, sticky="w", padx=5)
        panel.columnconfigure(4, weight=1)
        for row, (key, label) in enumerate((("strength", "Strength (MPa)"), ("cost", "Cost (USD/m³)"),
                                            ("carbon", "Carbon (kg CO₂e/m³)")), 1):
            ttk.Label(panel, text=label).grid(row=row, column=0, sticky="w", padx=5)
            cells = []
            for col in range(1, 5):
                cell = ttk.Label(panel, text="—", wraplength=315 if col == 4 else 0)
                cell.grid(row=row, column=col, sticky="w", padx=5, pady=3)
                cells.append(cell)
            self.headings[key] = cells
        ttk.Label(self, textvariable=self.notice, wraplength=800).grid(
            row=3, column=0, columnspan=2, sticky="w", pady=(7, 0))

    def _display(self, key, current, reference, rating, detail):
        value, baseline, badge, note = self.headings[key]
        value.configure(text=current)
        baseline.configure(text=reference)
        fg, bg = COLORS.get(rating, ("#34434a", "#e4e9eb"))
        badge.configure(text=rating, foreground=fg, background=bg, padding=(6, 2))
        note.configure(text=detail)

    def _clear(self):
        self.report = None
        self.save_button.state(["disabled"])
        self.pin_button.state(["disabled"])
        for key in self.headings:
            self._display(key, "—", "—", "—", "")

    def _edited(self, *_):
        if self.pending is None:
            self._clear()
            self.notice.set("")
            self.pending = self.after(75, self.refresh)

    def refresh(self):
        if self.pending is not None:
            self.after_cancel(self.pending)
            self.pending = None
        rows = {key: (control.text.get(), self.prices[key].get(), self.emissions[key].get())
                for key, control in self.amounts.items()}
        try:
            report = assess(rows, self.age.text.get(), self.target.get(), self.tolerance.get(),
                            self.reference, self.reference_name.get())
        except ValueError as error:
            self._clear()
            self.notice.set(str(error))
            return

        self.report = report
        comparison = report["reference_comparison"]
        target = comparison["target_mpa"]
        detail = "Set a strength target to rate." if target is None else (
            f"Target {hundredths(target)} MPa · model RMSE {GROUPED_RMSE:.2f} MPa")
        self._display("strength", str(hundredths(report["strength_mpa"])),
                      str(hundredths(comparison["reference_strength_mpa"])), comparison["strength_rating"], detail)
        for key, field in (("cost", "cost_usd_per_m3"), ("carbon", "carbon_kg_co2e_per_m3")):
            estimate, compared = report[field], comparison[key]
            baseline = compared["reference_total"]
            current = str(hundredths(estimate["known_subtotal"]))
            change = compared["difference_pct"]
            if estimate["missing"]:
                current += " subtotal"
                detail = "Missing: " + ", ".join(NAMES[name] for name in estimate["missing"])
            elif change is None:
                detail = "Reference total is zero or incomplete."
            else:
                detail = f"{change:+.2f}% vs {self.reference_name.get()} (±{comparison['tolerance_pct']:g}%)"
            self._display(key, current, "—" if baseline is None else str(hundredths(baseline)),
                          compared["rating"], detail)
        self.notice.set(f"{report['age_days']}-day predictions   ·   Water/cement {report['water_cement_ratio']:.3f}"
                        f"   ·   Water/binder {report['water_binder_ratio']:.3f}")
        self.save_button.state(["!disabled"])
        self.pin_button.state(["!disabled"])

    def pin(self):
        if self.report is not None:
            self.reference = dict(self.report["ingredients_kg_per_m3"])
            self.reference_name.set("Pinned mix")
            self.refresh()

    def restore(self):
        self.reference = dict(OPC_380)
        self.reference_name.set("OPC 380")
        self.refresh()

    def save(self):
        if self.report is None:
            return
        path = filedialog.asksaveasfilename(parent=self, defaultextension=".json",
                                            filetypes=[("Mix Lab calculation", "*.json")])
        if path:
            try:
                save_report(path, self.report)
            except OSError as error:
                messagebox.showerror("Could not save calculation", str(error), parent=self)


def save_report(path, report):
    # Replace the destination only after the entire calculation is on disk.
    destination = Path(path)
    contents = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=destination.parent,
                                         delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(contents + "\n")
        os.replace(temporary, destination)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def create_window():
    root = tk.Tk()
    root.title("AstraMix · Mix Lab")
    style = ttk.Style(root)
    style.theme_use("clam")
    family = font.nametofont("TkDefaultFont").actual("family")
    style.configure(".", background="#f4f6f5", foreground="#1e3336")
    style.configure("Title.TLabel", font=(family, 19, "bold"))
    style.configure("Emphasis.TLabel", font=(family, 10, "bold"))
    style.configure("TLabelframe.Label", foreground="#164f54", font=(family, 10, "bold"))
    style.configure("Save.TButton", background="#16585c", foreground="white", padding=(12, 5))
    style.map("Save.TButton", background=[("disabled", "#d6dedd"), ("active", "#10484c")],
              foreground=[("disabled", "#4c5c5e"), ("active", "white")])
    RatedCalculator(root).pack(fill="both", expand=True)
    root.update_idletasks()
    root.minsize(root.winfo_reqwidth(), root.winfo_reqheight())
    return root


if __name__ == "__main__":
    create_window().mainloop()
