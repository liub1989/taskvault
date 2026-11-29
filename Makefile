.PHONY: test test-realm test-mcp test-live test-e2e verify prepare
test: test-realm test-mcp
test-realm:
	gno test -v ./r/taskvault
test-mcp:
	npm test --prefix mcp
test-live:
	npm run test:live --prefix mcp
test-e2e:
	node scripts/local-e2e.mjs
verify:
	node scripts/verify-packages.mjs
	node scripts/preflight.mjs
prepare:
	node scripts/prepare-deployment.mjs
