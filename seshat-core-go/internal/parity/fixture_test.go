package parity

import "testing"

func TestPaymentFixtureRegression(t *testing.T) {
	result, err := RunRegressionFixtures([]string{"fixtures/payment.basic.yaml"})
	if err != nil {
		t.Fatal(err)
	}
	if result.Failed != 0 {
		t.Fatalf("expected no failures, got %+v", result.Failures)
	}
	if result.CaseCount == 0 {
		t.Fatal("expected fixture cases")
	}
}
