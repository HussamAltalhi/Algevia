"""Checks of lesson examples that need code of their own (docs/EDUCATIONAL_CONTENT_SPEC.md, `check: {by: script}`).

One module per lesson or topic. Each module defines CHECKS = {"<example or check id>": function(given, answer)}; the
function recomputes the answer from `given` by another method than the text uses and returns True or a message.
"""
