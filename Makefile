PORT ?= 9011

.PHONY: dev test qa clean

dev:
	npm run build
	python3 -m http.server $(PORT) --bind 127.0.0.1 -d demo

test:
	npm test

qa:
	npm run typecheck
	web-qa --dir demo --viewports 1440x900,390x844 --themes light,dark --no-external

clean:
	rm -rf .tsbuildinfo
