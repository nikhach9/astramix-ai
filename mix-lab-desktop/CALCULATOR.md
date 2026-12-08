# Mix Lab desktop calculator

Compare two conventional concrete trial mixes offline. The app predicts compressive strength at the selected curing age, estimates cost in USD/m³ and estimates embodied carbon in kg CO₂e/m³.

![Desktop calculator showing the default trial alongside OPC 380 and its three ratings](calculator-preview.png)

## Open on Windows

Extract the repository ZIP, open the `mix-lab-desktop` folder and double-click **Start_Calculator.bat**. Python 3.10 or newer with Tcl/Tk is required. The model is included. The app uses only the Python standard library and works offline. From a terminal in the same folder, run `py -3 rated_calculator.py`.

## Try the comparison

1. Open the calculator. With the starting recipe at 28 days and a 40 MPa target, the strength is **52.97 MPa (Good)**. Cost is **81.60 USD/m³ (Normal)** and carbon is **326.40 kg CO₂e/m³ (Good)** against OPC 380. The OPC 380 recipe uses 380 kg of cement, 175 kg of water, 2.5 kg of superplasticizer, 1,040 kg of coarse aggregate and 760 kg of fine aggregate per cubic metre.
2. Drag the cement slider, or type an exact quantity in its box. All seven ingredient sliders and the curing age have their own limits. Invalid entries clear the previous result and show the allowed range. The combined water-to-binder ratio must also fall between 0.20 and 1.00.
3. To compare your own two recipes, enter the first and choose **Use this mix as reference**. Change an ingredient for the second mix. The table keeps both sets of results visible. Both recipes use the same age, unit prices and emissions factors. **Restore OPC 380** returns to the original reference.
4. Click **Unit factors** to change an assumption. A blank factor on a used ingredient gives a known subtotal and names the missing ingredient. A zero is a known value. **Save calculation…** exports both recipes, the factors, the target, the tolerance, the model identifier and the results to JSON.

## How to read the ratings

| Metric | Good | Normal | Poor |
| --- | --- | --- | --- |
| Strength | Prediction meets the target plus the model's grouped validation RMSE | Prediction meets the target with a smaller margin | Prediction is below the target |
| Cost and carbon, each independently | More than 5% below the reference | Within 5% of the reference, including both boundaries | More than 5% above the reference |

The default tolerance is adjustable from 0% to 50%. A blank strength target leaves the prediction visible without a grade. A missing factor on an active ingredient or a zero reference total prevents a percentage rating for the affected metric. The bundled model's RMSE is about 5.49 MPa. Each prediction is a laboratory strength estimate.

## Run the checks

From `mix-lab-desktop`, run `py -3 -m unittest discover -s tests -v` on Windows or `python3 -m unittest discover -s tests -v` on Linux. The window tests need a desktop display. They exercise a real slider drag, invalid typed input, pinning and JSON export.

## Source and project history

The shared recipe evaluator and offline model reader match the December 8 desktop starter. OpenAI Codex assisted with that starter and this calculator, including the rating code, interface and tests. The grouped model was fitted using I-Cheng Yeh's UCI Concrete Compressive Strength dataset. The screenshot shows the running Tk desktop application on Linux. Windows uses its installed fonts and display scaling.

This separate branch adds the calculator beside the other desktop work. Its entry point is `rated_calculator.py`. The recipe shortlisting algorithm and the multi-recipe worksheet are separate work.

[AstraMix reference and rating logic](https://github.com/nikhach9/astramix-ai/blob/a126192f61c7947b1c8137a9f7687bd1c0f7e9fe/astramix_php/src/MixLab/MixLabService.php) · [Model, input limits and validation metrics](https://github.com/nikhach9/astramix-ai/tree/a126192f61c7947b1c8137a9f7687bd1c0f7e9fe/artifacts/models/strength/grouped_v1) · [UCI dataset and CC BY 4.0 license](https://doi.org/10.24432/C5PK67)
