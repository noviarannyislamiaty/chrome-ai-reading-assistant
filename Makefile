NODE ?= node
PYTHON ?= python3

.PHONY: test eval demo assets all
test:
	$(NODE) --test 'tests/*.test.mjs'

eval:
	$(NODE) scripts/evaluate.mjs

demo:
	$(NODE) scripts/build-demo.mjs

assets:
	$(PYTHON) scripts/make_assets.py

all: demo eval assets test
