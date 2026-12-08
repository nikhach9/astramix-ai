import json
import math
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rating_rules import OPC_380, SLIDER_STEPS, assess, compare_total, slider_position, slider_value, strength_rating
from recipe import INGREDIENTS


def recipe_rows():
    return {i.key: [str(i.example), str(i.unit_price), str(i.unit_carbon)] for i in INGREDIENTS}


def calculated(rows=None, age="28", target="40", band="5", reference=OPC_380):
    return assess(rows or recipe_rows(), age, target, band, reference, "Reference")


class CalculatorRules(unittest.TestCase):
    def test_default_recipe_and_actual_reference(self):
        recipe = calculated()
        result = recipe["reference_comparison"]
        self.assertAlmostEqual(recipe["strength_mpa"], 52.97, places=2)
        self.assertAlmostEqual(result["reference_strength_mpa"], 54.61, places=2)
        self.assertEqual(recipe["cost_usd_per_m3"]["total"], 81.60)
        self.assertEqual(recipe["carbon_kg_co2e_per_m3"]["total"], 326.4025)
        self.assertEqual(result["strength_rating"], "Good")
        self.assertEqual(result["cost"], {"rating": "Normal", "reference_total": 83.0, "difference_pct": -1.69})
        self.assertEqual(result["carbon"], {"rating": "Good", "reference_total": 352.8025, "difference_pct": -7.48})

    def test_strength_target_edges_use_full_model_error(self):
        for prediction, label in [(39.99, "Poor"), (40, "Normal"), (45.49, "Normal"), (45.50, "Good")]:
            with self.subTest(prediction=prediction):
                self.assertEqual(strength_rating(prediction, 40), label)
        for target, label in [("50", "Normal"), ("53", "Poor"), ("", "No target")]:
            with self.subTest(target=target):
                self.assertEqual(calculated(target=target)["reference_comparison"]["strength_rating"], label)

    def test_cost_and_carbon_tolerance_edges_include_equal_percentages(self):
        for value, label in [(94.99, "Good"), (94.995, "Normal"), (95, "Normal"), (100, "Normal"),
                             (105, "Normal"), (105.01, "Poor")]:
            with self.subTest(value=value):
                result = compare_total({"total": value}, {"total": 100}, 5)
                self.assertEqual(result["rating"], label)
        self.assertEqual(calculated(band="0")["reference_comparison"]["cost"]["rating"], "Good")
        self.assertEqual(calculated(band="8")["reference_comparison"]["carbon"]["rating"], "Normal")

    def test_missing_and_zero_factors_have_different_meanings(self):
        rows = recipe_rows()
        rows["cement"][1], rows["fly_ash"][2] = "", ""
        report = calculated(rows)
        self.assertEqual(report["cost_usd_per_m3"]["known_subtotal"], 39.60)
        self.assertEqual(report["cost_usd_per_m3"]["missing"], ["cement"])
        self.assertEqual(report["reference_comparison"]["cost"]["rating"], "Incomplete estimate")
        self.assertEqual(report["reference_comparison"]["carbon"]["rating"], "Good")
        for values in rows.values():
            values[1] = "0"
        result = calculated(rows)["reference_comparison"]["cost"]
        self.assertEqual(result, {"rating": "No comparable reference", "reference_total": 0, "difference_pct": None})

    def test_missing_factor_in_reference_does_not_hide_complete_current_total(self):
        rows = recipe_rows()
        rows["fly_ash"][1] = ""
        report = calculated(rows, reference={**OPC_380, "fly_ash": 25})
        self.assertEqual(report["cost_usd_per_m3"]["total"], 81.60)
        self.assertEqual(report["reference_comparison"]["cost"]["rating"], "No comparable reference")
        self.assertIsNone(report["reference_comparison"]["cost"]["reference_total"])

    def test_pinned_recipe_reprices_and_ages_on_the_same_basis(self):
        rows = recipe_rows()
        reference = calculated(rows)["ingredients_kg_per_m3"]
        rows["cement"][1] = "0.25"
        initial = calculated(rows, age="7", reference=reference)
        baseline = initial["reference_comparison"]
        self.assertEqual(baseline["reference_strength_mpa"], initial["strength_mpa"])
        self.assertEqual(baseline["cost"]["reference_total"], 127.10)
        self.assertEqual(baseline["cost"]["difference_pct"], 0)
        rows["cement"][0] = "390"
        edited = calculated(rows, age="7", reference=reference)
        self.assertGreater(edited["cost_usd_per_m3"]["total"], baseline["cost"]["reference_total"])
        self.assertEqual(edited["reference_comparison"]["ingredients_kg_per_m3"]["cement"], 350)

    def test_slider_endpoints_and_all_ingredient_limits(self):
        for item in INGREDIENTS:
            with self.subTest(item=item.key):
                step = SLIDER_STEPS[item.key]
                last = math.ceil(slider_position(item.maximum, item.minimum, item.maximum, step))
                self.assertEqual(slider_value(0, item.minimum, item.maximum, step), item.minimum)
                self.assertEqual(slider_value(last, item.minimum, item.maximum, step), item.maximum)
                rows = recipe_rows()
                rows["blast_furnace_slag"][0] = "100"
                for edge in [item.minimum, item.maximum]:
                    rows[item.key][0] = str(edge)
                    self.assertEqual(calculated(rows)["ingredients_kg_per_m3"][item.key], edge)
                for outside in [item.minimum - .01, item.maximum + .01]:
                    rows[item.key][0] = str(outside)
                    with self.assertRaisesRegex(ValueError, item.name):
                        calculated(rows)
        self.assertEqual(slider_value(1, 121.75, 247, .5), 122.25)
        self.assertEqual(slider_value(251, 121.75, 247, .5), 247)
        self.assertEqual(slider_position(175, 121.75, 247, .5), 106.5)

    def test_age_water_binder_and_settings(self):
        for age in ["0", "366", "27.5", "nan", ""]:
            with self.subTest(age=age), self.assertRaises(ValueError):
                calculated(age=age)
        for age in [1, 365]:
            self.assertEqual(calculated(age=str(age))["age_days"], age)
        rows = recipe_rows()
        rows["cement"][0] = "102"
        with self.assertRaisesRegex(ValueError, "between 0.20 and 1.00"):
            calculated(rows)
        for target in ["0", "151", "inf"]:
            with self.subTest(target=target), self.assertRaises(ValueError):
                calculated(target=target)
        for band in ["-1", "51", "nan"]:
            with self.subTest(band=band), self.assertRaises(ValueError):
                calculated(band=band)


class CalculatorWindow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import tkinter as tk
        from rated_calculator import RatedCalculator, create_window
        try:
            cls.root = create_window()
        except tk.TclError as error:
            if "display" in str(error).lower():
                raise unittest.SkipTest(f"A desktop display is required: {error}") from error
            raise
        cls.app = next(widget for widget in cls.root.winfo_children() if isinstance(widget, RatedCalculator))
        cls.root.update()

    @classmethod
    def tearDownClass(cls):
        cls.root.destroy()

    def setUp(self):
        for item in INGREDIENTS:
            self.app.amounts[item.key].text.set(str(item.example))
            self.app.prices[item.key].set(str(item.unit_price))
            self.app.emissions[item.key].set(str(item.unit_carbon))
        self.app.age.text.set("28")
        self.app.target.set("40")
        self.app.tolerance.set("5")
        self.app.restore()
        self.root.update()

    def test_mouse_drag_and_typed_fraction_share_the_same_input(self):
        control = self.app.amounts["fly_ash"]
        scale = control.scale
        start_x, y = scale.coords(0)
        end_x, _ = scale.coords(float(scale.cget("to")))
        scale.event_generate("<ButtonPress-1>", x=start_x, y=y)
        scale.event_generate("<B1-Motion>", x=end_x, y=y)
        scale.event_generate("<ButtonRelease-1>", x=end_x, y=y)
        # Process the real debounced event, as a user dragging the thumb would.
        self.root.after(250, self.root.quit)
        self.root.mainloop()
        self.assertEqual(float(control.text.get()), 200.1)
        self.assertEqual(self.app.report["ingredients_kg_per_m3"]["fly_ash"], 200.1)
        control.entry.delete(0, "end")
        control.entry.insert(0, "37.25")
        self.app.refresh()
        self.assertEqual(control.thumb.get(), 37.25)
        self.assertEqual(self.app.report["ingredients_kg_per_m3"]["fly_ash"], 37.25)

    def test_invalid_edit_clears_visible_values_and_blocks_saving(self):
        self.app.amounts["water"].text.set("247.01")
        self.assertIsNone(self.app.report)
        self.assertTrue(self.app.save_button.instate(["disabled"]))
        self.app.refresh()
        self.assertIn("121.75", self.app.notice.get())
        self.assertEqual(self.app.headings["strength"][0].cget("text"), "—")
        self.app.amounts["water"].text.set("247")
        self.app.refresh()
        self.assertTrue(self.app.save_button.instate(["!disabled"]))

    def test_pinned_comparison_visible_and_exported(self):
        self.app.pin_button.invoke()
        self.app.amounts["cement"].text.set("390")
        self.app.target.set("150")
        self.app.refresh()
        self.assertEqual(self.app.headings["strength"][2].cget("text"), "Poor")
        self.assertEqual(self.app.headings["cost"][2].cget("text"), "Poor")
        self.assertEqual(self.app.headings["carbon"][2].cget("text"), "Poor")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "comparison.json"
            with patch("rated_calculator.filedialog.asksaveasfilename", return_value=str(path)):
                self.app.save_button.invoke()
            saved = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(saved, self.app.report)
        self.assertEqual(saved["reference_comparison"]["ingredients_kg_per_m3"]["cement"], 350)
        self.assertEqual(saved["ingredients_kg_per_m3"]["cement"], 390)
        self.app.restore()
        self.assertEqual(self.app.report["reference_comparison"]["name"], "OPC 380")


if __name__ == "__main__":
    unittest.main()
