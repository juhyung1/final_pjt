"""Execute the default offline notebook in its real local Jupyter kernel."""
import os
from pathlib import Path

import nbformat
from nbclient import NotebookClient

root = Path(__file__).resolve().parent
os.environ['JUPYTER_PATH'] = str(root / '.venv' / 'share' / 'jupyter')
path = root / '2026-12-09-챗봇-프롬프트-평가.ipynb'
notebook = nbformat.read(path, as_version=4)
nbformat.validate(notebook)
config = next(cell for cell in notebook.cells if cell.cell_type == 'code' and 'ENABLE_LIVE =' in cell.source)
if 'ENABLE_LIVE = False' not in config.source or 'MAX_MODEL_CALLS = 0' not in config.source:
    raise RuntimeError('Offline verification requires live disabled and zero budget')
NotebookClient(notebook, timeout=60, kernel_name='assistant-eval', resources={
    'metadata': {'path': str(root)}}).execute()
out = root / 'results'
out.mkdir(exist_ok=True)
nbformat.write(notebook, out / 'offline-executed.ipynb')
print(f'Notebook valid; {sum(c.cell_type == "code" for c in notebook.cells)} code cells executed; live calls disabled')
