# Independent SymPy verification of every published exercise; stamps the manifests.
. "$PSScriptRoot\_common.ps1"
& $Py -I (Join-Path $Root 'scripts\verify\verify_corpus_sympy.py') --stamp
if ($LASTEXITCODE -ne 0) { throw "Verification FAILED - see reports\data\sympy-verification.json" }
# Independent re-derivation of every worked-solution step (exact arithmetic, no project code).
& $Py -I (Join-Path $Root 'scripts\verify\verify_steps.py')
if ($LASTEXITCODE -ne 0) { throw "Step verification FAILED - rerun with --json <file> for details" }
