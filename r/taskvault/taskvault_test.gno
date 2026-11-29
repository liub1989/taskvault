package taskvault

import (
	"chain"
	"chain/banker"
	"chain/runtime"
	"fmt"
	"strings"
	"testing"

	"gno.land/p/nt/avl/v0"
)

var alice = chain.PackageAddress("gno.land/r/taskvault/test/alice")
var bob = chain.PackageAddress("gno.land/r/taskvault/test/bob")
var eve = chain.PackageAddress("gno.land/r/taskvault/test/eve")

func reset() {
	bounties = avl.Tree{}
	contributors = avl.Tree{}
	rankings = avl.Tree{}
	statusIndex = avl.Tree{}
	historyIndex = avl.Tree{}
	nextID = 1
	locked = 0
	deposited = 0
	paid = 0
	refunded = 0
	completed = 0
	testing.SetHeight(100)
	testing.SetOriginSend(nil)
}

func sent(amount int64) {
	testing.SetOriginSend(chain.Coins{{"ugnot", amount}})
	// SetOriginSend configures the envelope; bank state must separately model
	// the ABCI message's inbound transfer before entering the realm.
	testing.IssueCoins(chain.PackageAddress(realmPath), chain.Coins{{"ugnot", amount}})
}

func expect(t *testing.T, message string, fn func()) {
	t.Helper()
	err := revive(fn)
	if err == nil || !strings.Contains(fmt.Sprint(err), message) {
		t.Fatalf("expected %q, got %v", message, err)
	}
}

func contains(t *testing.T, output, value string) {
	t.Helper()
	if !strings.Contains(output, value) {
		t.Fatalf("missing %q in %s", value, output)
	}
}

func conserved(t *testing.T) {
	t.Helper()
	if deposited != locked+paid+refunded {
		t.Fatal("deposit conservation failed")
	}
	var sum int64
	bounties.Iterate("", "", func(_ string, v any) bool { sum += v.(*bounty).Escrow; return false })
	if sum != locked {
		t.Fatal("individual escrows do not sum to TVL")
	}
}

func TestEndToEndTopupRevisionAndPayout(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(2000000)
	id := CreateBounty(cross(cur), "Ship parser", "https://github.com/example/repo", "https://github.com/example/repo/issues/1", " Go,parser ", "intermediate", 200)
	sent(1000000)
	AddFunding(cross(cur), id)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "", "I will add a parser and document the grammar.")
	testing.SetRealm(testing.NewUserRealm(alice))
	Assign(cross(cur), id, bob)
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "https://github.com/example/repo/pull/2", "Ready for review")
	testing.SetRealm(testing.NewUserRealm(alice))
	RequestRevision(cross(cur), id, "Add malformed input coverage")
	if get(id).Status != "revision" {
		t.Fatal("missing revision state")
	}
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "https://github.com/example/repo/pull/2", "Coverage added")
	before := banker.NewReadonlyBanker().GetCoin(bob, "ugnot")
	testing.SetRealm(testing.NewUserRealm(alice))
	ApproveAndPayout(cross(cur), id, 5)
	if banker.NewReadonlyBanker().GetCoin(bob, "ugnot")-before != 3000000 {
		t.Fatal("incorrect actual bank payout")
	}
	if get(id).Escrow != 0 || get(id).Winner != bob || locked != 0 || paid != 3000000 {
		t.Fatal("incorrect paid state")
	}
	r := rep(bob)
	if r.Completed != 1 || r.Earned != 3000000 || r.Streak != 1 || r.RatingSum != 5 {
		t.Fatal("incorrect reputation")
	}
	contains(t, SearchJSON("paid", "go", 0), "Ship parser")
	contains(t, Render("leaderboard"), "3.000000 GNOT")
	conserved(t)
}

func TestUnassignedRefund(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(40)
	id := CreateBounty(cross(cur), "Refund task", "https://example.com/repo", "https://example.com/issue", "docs", "starter", 200)
	testing.SetOriginSend(nil)
	before := banker.NewReadonlyBanker().GetCoin(alice, "ugnot")
	CancelBounty(cross(cur), id)
	if banker.NewReadonlyBanker().GetCoin(alice, "ugnot")-before != 40 || get(id).Status != "cancelled" {
		t.Fatal("refund failed")
	}
	expect(t, "closed", func() { CancelBounty(cross(cur), id) })
	conserved(t)
}

func TestExpiryBoundaryAndAssignedRefund(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(80)
	id := CreateBounty(cross(cur), "Expiry task", "https://example.com/repo", "https://example.com/issue", "docs", "starter", 200)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "", "I can write docs")
	testing.SetRealm(testing.NewUserRealm(alice))
	Assign(cross(cur), id, bob)
	testing.SetHeight(199)
	expect(t, "before expiry", func() { CancelBounty(cross(cur), id) })
	testing.SetHeight(200)
	testing.SetRealm(testing.NewUserRealm(bob))
	expect(t, "expired", func() { ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "Done") })
	testing.SetRealm(testing.NewUserRealm(alice))
	CancelBounty(cross(cur), id)
	if refunded != 80 || locked != 0 {
		t.Fatal("expired refund failed")
	}
	conserved(t)
}

func TestUnauthorizedMutations(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(10)
	id := CreateBounty(cross(cur), "Owned task", "https://example.com/repo", "https://example.com/issue", "go", "advanced", 200)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(eve))
	expect(t, "maintainer only", func() { CancelBounty(cross(cur), id) })
	expect(t, "maintainer only", func() { Assign(cross(cur), id, bob) })
	expect(t, "maintainer only", func() { RequestRevision(cross(cur), id, "bad") })
	expect(t, "maintainer only", func() { ApproveAndPayout(cross(cur), id, 5) })
	testing.SetOriginSend(chain.Coins{{"ugnot", 1}})
	expect(t, "maintainer only", func() { AddFunding(cross(cur), id) })
	if get(id).Escrow != 10 || get(id).Status != "open" {
		t.Fatal("unauthorized state change")
	}
	conserved(t)
}

func TestRejectZeroMixedAndWrongDenomination(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	for _, coins := range []chain.Coins{nil, {{"ugnot", 0}}, {{"ugnot", -1}}, {{"ufoo", 10}}, {{"ufoo", 1}, {"ugnot", 10}}} {
		testing.SetOriginSend(coins)
		expect(t, "positive ugnot only", func() {
			CreateBounty(cross(cur), "Bad payment", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
		})
	}
	if nextID != 1 || locked != 0 {
		t.Fatal("bad payments changed state")
	}
}

func TestRejectIntermediaryAndEphemeralPaymentSpoof(cur realm, t *testing.T) {
	reset()
	sent(10)
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/attacker/wrapper"))
	expect(t, "direct user call", func() {
		CreateBounty(cross(cur), "Spoof", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	})
	testing.SetRealm(runtime.NewRealm(alice, "gno.land/e/"+string(alice)+"/run"))
	expect(t, "direct user call", func() {
		CreateBounty(cross(cur), "Spoof", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	})
	if locked != 0 {
		t.Fatal("spoof credited escrow")
	}
}

func TestDoublePayoutAndClosedState(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(99)
	id := CreateBounty(cross(cur), "Pay once", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "Done")
	testing.SetRealm(testing.NewUserRealm(alice))
	Assign(cross(cur), id, bob)
	expect(t, "rating", func() { ApproveAndPayout(cross(cur), id, 6) })
	ApproveAndPayout(cross(cur), id, 4)
	before := banker.NewReadonlyBanker().GetCoin(bob, "ugnot")
	expect(t, "payable submission", func() { ApproveAndPayout(cross(cur), id, 5) })
	expect(t, "closed", func() { CancelBounty(cross(cur), id) })
	expect(t, "closed", func() { RequestRevision(cross(cur), id, "Again") })
	testing.SetOriginSend(chain.Coins{{"ugnot", 10}})
	expect(t, "closed", func() { AddFunding(cross(cur), id) })
	if banker.NewReadonlyBanker().GetCoin(bob, "ugnot") != before || rep(bob).Completed != 1 {
		t.Fatal("double spend")
	}
	conserved(t)
}

func TestStateMachineAndSubmissionIsolation(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(100)
	id := CreateBounty(cross(cur), "State machine", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	testing.SetOriginSend(nil)
	expect(t, "cannot claim own", func() { ApplyOrSubmit(cross(cur), id, "", "Self award") })
	expect(t, "apply first", func() { Assign(cross(cur), id, bob) })
	expect(t, "revision requires", func() { RequestRevision(cross(cur), id, "Premature") })
	expect(t, "payable submission", func() { ApproveAndPayout(cross(cur), id, 5) })
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "", "First application")
	ApplyOrSubmit(cross(cur), id, "", "Updated application")
	if len(get(id).Applicants) != 1 {
		t.Fatal("duplicate applicant")
	}
	testing.SetRealm(testing.NewUserRealm(alice))
	Assign(cross(cur), id, bob)
	expect(t, "requires open", func() { Assign(cross(cur), id, eve) })
	testing.SetOriginSend(chain.Coins{{"ugnot", 10}})
	expect(t, "requires open", func() { AddFunding(cross(cur), id) })
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(eve))
	expect(t, "already assigned", func() { ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "Steal") })
	testing.SetRealm(testing.NewUserRealm(bob))
	expect(t, "must submit a PR", func() { ApplyOrSubmit(cross(cur), id, "", "Empty") })
	if get(id).Applicants[0].Note != "Updated application" {
		t.Fatal("rejected submission mutated state")
	}
	conserved(t)
}

func TestOverflowAndValidation(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginSend(chain.Coins{{"ugnot", 1}})
	expect(t, "future", func() {
		CreateBounty(cross(cur), "Past", "https://example.com/repo", "https://example.com/issue", "go", "starter", 100)
	})
	expect(t, "difficulty", func() {
		CreateBounty(cross(cur), "Bad tier", "https://example.com/repo", "https://example.com/issue", "go", "impossible", 200)
	})
	expect(t, "https", func() {
		CreateBounty(cross(cur), "Bad URL", "javascript:alert(1)", "https://example.com/issue", "go", "starter", 200)
	})
	expect(t, "invalid tag", func() {
		CreateBounty(cross(cur), "Bad tag", "https://example.com/repo", "https://example.com/issue", "<script>", "starter", 200)
	})
	expect(t, "length", func() {
		CreateBounty(cross(cur), "", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	})
	locked = maxInt
	expect(t, "overflow", func() {
		CreateBounty(cross(cur), "Overflow", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	})
	if nextID != 1 {
		t.Fatal("overflow created bounty")
	}
}

func TestUnexpectedPaymentRejected(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(5)
	id := CreateBounty(cross(cur), "No stray funds", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	expect(t, "unexpected payment", func() { CancelBounty(cross(cur), id) })
	if get(id).Escrow != 5 {
		t.Fatal("stray payment changed escrow")
	}
}

func TestRenderEveryRouteAndSanitization(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(1234567)
	id := CreateBounty(cross(cur), "Fix [parser] | <script>", "https://example.com/repo", "https://example.com/issue", "go,parser", "advanced", 200)
	contains(t, Render(""), "TaskVault")
	contains(t, Render(""), "1.234567 GNOT")
	contains(t, Render("?status=open&tag=parser"), "advanced")
	contains(t, Render("?tag=missing"), "No matching")
	contains(t, Render("bounty/1"), "Total funded")
	contains(t, Render("bounty/1"), "$help&func=AddFunding")
	contains(t, Render("leaderboard"), "Builders who ship")
	contains(t, Render("u/"+string(alice)), "maintainer history")
	contains(t, Render("u/<script>"), "Invalid profile")
	contains(t, Render("bounty/999"), "not found")
	contains(t, Render("bounty/-1"), "not found")
	contains(t, Render("bounty/invalid"), "not found")
	contains(t, Render("unknown"), "Page not found")
	contains(t, Render(strings.Repeat("x", 1025)), "too long")
	if strings.Contains(Render(""), "<script>") {
		t.Fatal("unsafe markup escaped sanitization")
	}
	contains(t, Render(""), `\|`)
	contains(t, BountyJSON(id), "1234567")
	contains(t, StatsJSON(), "escrow_ugnot")
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "**untrusted** <script>")
	testing.SetRealm(testing.NewUserRealm(alice))
	Assign(cross(cur), id, bob)
	RequestRevision(cross(cur), id, "Fix <script> [review]")
	contains(t, Render("bounty/1"), "Maintainer review")
	if strings.Contains(Render("bounty/1"), "<script>") {
		t.Fatal("unsafe notes")
	}
}

func TestSearchPaginationAndExactTag(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	for i := 0; i < 23; i++ {
		sent(1)
		CreateBounty(cross(cur), "Paged task", "https://example.com/repo", "https://example.com/issue", "go,golang", "starter", 200)
	}
	page := SearchJSON("open", "go", 0)
	if strings.Count(page, "\"id\"") != 20 {
		t.Fatal("first page must have 20 items")
	}
	page = SearchJSON("open", "go", 20)
	if strings.Count(page, "\"id\"") != 3 {
		t.Fatal("second page must have 3 items")
	}
	contains(t, SearchJSON("open", "gol", 0), "\"items\":[]")
	contains(t, SearchJSON("paid", "", 0), "\"items\":[]")
	contains(t, SearchJSON("open", "", maxInt), "\"items\":[]")
	conserved(t)
}

func TestIndependentMilestoneEscrows(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(10)
	a := CreateBounty(cross(cur), "Milestone 1", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	sent(20)
	b := CreateBounty(cross(cur), "Milestone 2", "https://example.com/repo", "https://example.com/issue", "go", "advanced", 300)
	testing.SetOriginSend(nil)
	CancelBounty(cross(cur), a)
	if get(b).Escrow != 20 || locked != 20 {
		t.Fatal("milestone escrow contamination")
	}
	conserved(t)
}

func TestReputationRankingAndStreakReset(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	for i := 0; i < 3; i++ {
		sent(10)
		id := CreateBounty(cross(cur), "Reputation task", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
		testing.SetOriginSend(nil)
		testing.SetRealm(testing.NewUserRealm(bob))
		ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "Done")
		testing.SetRealm(testing.NewUserRealm(alice))
		Assign(cross(cur), id, bob)
		if i < 2 {
			ApproveAndPayout(cross(cur), id, int64(4+i))
		} else {
			testing.SetHeight(200)
			CancelBounty(cross(cur), id)
		}
	}
	r := rep(bob)
	if r.Completed != 2 || r.Streak != 0 || rating(r) != "4.5 / 5" || rankings.Size() != 1 {
		t.Fatal("reputation/rank mismatch")
	}
	contains(t, Render("u/"+string(bob)), "0.000020 GNOT")
	conserved(t)
}

func TestTopupZeroOverflowAndExpiry(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(5)
	id := CreateBounty(cross(cur), "Topup validation", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	for _, coins := range []chain.Coins{nil, {{"ugnot", 0}}, {{"ufoo", 1}}, {{"ugnot", -1}}, {{"ufoo", 1}, {"ugnot", 1}}} {
		testing.SetOriginSend(coins)
		expect(t, "positive ugnot only", func() { AddFunding(cross(cur), id) })
	}
	b := get(id)
	b.Escrow = maxInt
	b.Funded = maxInt
	locked = maxInt
	deposited = maxInt
	testing.SetOriginSend(chain.Coins{{"ugnot", 1}})
	expect(t, "overflow", func() { AddFunding(cross(cur), id) })
	if b.Escrow != maxInt || b.Funded != maxInt || locked != maxInt || deposited != maxInt {
		t.Fatal("overflow partially changed accounting")
	}
	testing.SetHeight(200)
	expect(t, "expired", func() { AddFunding(cross(cur), id) })
}

func TestReviewPayoutAfterDeadline(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(1)
	id := CreateBounty(cross(cur), "Review grace", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	testing.SetOriginSend(nil)
	testing.SetRealm(testing.NewUserRealm(bob))
	ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "Shipped before expiry")
	testing.SetRealm(testing.NewUserRealm(alice))
	Assign(cross(cur), id, bob)
	testing.SetHeight(200)
	ApproveAndPayout(cross(cur), id, 1)
	if get(id).Status != "paid" || rep(bob).RatingSum != 1 {
		t.Fatal("post-deadline review payout failed")
	}
	conserved(t)
}

func TestLeaderboardRanksCompletionsThenEarnings(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	for i := 0; i < 3; i++ {
		who := bob
		amount := int64(1)
		if i == 2 {
			who = eve
			amount = 1000
		}
		sent(amount)
		id := CreateBounty(cross(cur), "Rank test", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
		testing.SetOriginSend(nil)
		testing.SetRealm(testing.NewUserRealm(who))
		ApplyOrSubmit(cross(cur), id, "https://example.com/pr", "Done")
		testing.SetRealm(testing.NewUserRealm(alice))
		Assign(cross(cur), id, who)
		ApproveAndPayout(cross(cur), id, 5)
	}
	out := Render("leaderboard")
	if strings.Index(out, string(bob)) > strings.Index(out, string(eve)) {
		t.Fatal("completed milestones must outrank earnings")
	}
	if rankings.Size() != 2 {
		t.Fatal("stale or missing rank entries")
	}
	conserved(t)
}

func TestLimitsAndMissingBounty(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	sent(1)
	id := CreateBounty(cross(cur), "Bounded applicants", "https://example.com/repo", "https://example.com/issue", "go", "starter", 200)
	testing.SetOriginSend(nil)
	expect(t, "not found", func() { CancelBounty(cross(cur), 999) })
	testing.SetRealm(testing.NewUserRealm(bob))
	expect(t, "length", func() { ApplyOrSubmit(cross(cur), id, "", strings.Repeat("a", 1001)) })
	get(id).Applicants = make([]submission, 50)
	expect(t, "applicant limit", func() { ApplyOrSubmit(cross(cur), id, "", "One too many") })
	if len(get(id).Applicants) != 50 {
		t.Fatal("applicant bound changed")
	}
	if rating(reputation{RatingSum: maxInt, RatingCount: maxInt/5 + 1}) != "4.9 / 5" {
		t.Fatal("large rating average overflow")
	}
}

func TestJSONControlCharacters(t *testing.T) {
	if quote("\x00\a\v\n\"\\") != `"\u0000\u0007\u000b\u000a\"\\"` {
		t.Fatal("invalid JSON escapes")
	}
	if quote(`\x41`) != `"\\x41"` {
		t.Fatal("literal escape text changed")
	}
	if quote("\U000e0001") != "\"\U000e0001\"" {
		t.Fatal("Unicode scalar changed")
	}
}
