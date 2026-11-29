package orders

import "math"

const (
	FreeShippingOver = 50000 // cents
	ShippingCents    = 1500
)

var promos = map[string]float64{"ORESTES10": 0.10}

type Price struct{ Subtotal, Discount, Shipping, Total int }

// Calculate prices an order server-side. ok is false for an unknown promo code.
func Calculate(subtotal int, promo string) (Price, bool) {
	rate := 0.0
	if promo != "" {
		r, found := promos[promo]
		if !found {
			return Price{}, false
		}
		rate = r
	}
	p := Price{Subtotal: subtotal, Discount: int(math.Round(float64(subtotal) * rate))}
	if subtotal > 0 && subtotal < FreeShippingOver {
		p.Shipping = ShippingCents
	}
	p.Total = p.Subtotal - p.Discount + p.Shipping
	return p, true
}
