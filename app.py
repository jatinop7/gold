"""A tiny, session-backed demo storefront for fine gold jewellery."""

import os

from flask import Flask, abort, jsonify, redirect, render_template, request, session, url_for

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "local-demo-secret-change-before-launch")

CATEGORIES = ["All jewellery", "Earrings", "Necklaces", "Bracelets", "Rings"]

# Sample catalogue: prices and gold rates are illustrative demo values, not live market quotes.
PRODUCTS = [
    {"slug": "little-bloom-pendant", "name": "Little Bloom Pendant", "category": "Necklaces", "price": 18990, "weight": "2.14 g", "photo": "pendant", "badge": "Bestseller", "note": "A little bloom, always in season."},
    {"slug": "petal-studs", "name": "Petal Gold Studs", "category": "Earrings", "price": 14990, "weight": "1.72 g", "photo": "studs", "badge": "Just arrived", "note": "The everyday pair you'll keep forever."},
    {"slug": "twist-mini-hoops", "name": "Twist Mini Hoops", "category": "Earrings", "price": 21990, "weight": "2.56 g", "photo": "hoops", "badge": "Everyday favourite", "note": "A little shine, from coffee to cocktails."},
    {"slug": "meera-jhumkis", "name": "Meera Mini Jhumkis", "category": "Earrings", "price": 28990, "weight": "3.18 g", "photo": "jhumkas", "badge": "Hand-finished", "note": "A modern nod to a forever classic."},
    {"slug": "everyday-gold-bracelet", "name": "Everyday Gold Bracelet", "category": "Bracelets", "price": 25990, "weight": "2.90 g", "photo": "bracelet", "badge": "Made to layer", "note": "A soft golden line for your wrist."},
    {"slug": "little-light-ring", "name": "Little Light Ring", "category": "Rings", "price": 17990, "weight": "2.02 g", "photo": "ring", "badge": "A lovely gift", "note": "A tiny sparkle, with a lot of feeling."},
    {"slug": "daydream-pendant", "name": "Daydream Flower Pendant", "category": "Necklaces", "price": 22990, "weight": "2.48 g", "photo": "pendant", "badge": "New favourite", "note": "Fine, floral, and easy to make your own."},
    {"slug": "the-sunday-hoops", "name": "Sunday Hoops", "category": "Earrings", "price": 23990, "weight": "2.72 g", "photo": "hoops", "badge": "Only a few left", "note": "A polished little pair for every day."},
]


def find_product(slug):
    product = next((item for item in PRODUCTS if item["slug"] == slug), None)
    if product is None:
        abort(404)
    return product


def cart_lines():
    cart = session.get("cart", {})
    lines = []
    for slug, quantity in cart.items():
        product = next((item for item in PRODUCTS if item["slug"] == slug), None)
        if product:
            lines.append({"product": product, "quantity": quantity, "total": product["price"] * quantity})
    return lines


@app.context_processor
def shared_store_context():
    cart = session.get("cart", {})
    return {"cart_count": sum(cart.values()), "categories": CATEGORIES, "saved_slugs": session.get("wishlist", [])}


@app.get("/")
def home():
    return render_template("home.html", products=PRODUCTS[:4], page_title="Fine gold, for your every day")


@app.get("/shop")
def shop():
    query = request.args.get("q", "").strip()
    category = request.args.get("category", "All jewellery")
    sort = request.args.get("sort", "featured")
    matches = PRODUCTS
    if category != "All jewellery":
        matches = [item for item in matches if item["category"] == category]
    if query:
        lowered = query.casefold()
        matches = [item for item in matches if lowered in (item["name"] + " " + item["category"] + " " + item["note"]).casefold()]
    if sort == "price-low":
        matches = sorted(matches, key=lambda item: item["price"])
    elif sort == "price-high":
        matches = sorted(matches, key=lambda item: item["price"], reverse=True)
    return render_template("shop.html", products=matches, query=query, category=category, sort=sort, page_title="Shop gold jewellery")


@app.get("/product/<slug>")
def product_detail(slug):
    product = find_product(slug)
    related = [item for item in PRODUCTS if item["category"] == product["category"] and item["slug"] != slug][:4]
    return render_template("product.html", product=product, related=related, page_title=product["name"])


@app.get("/cart")
def cart():
    lines = cart_lines()
    subtotal = sum(line["total"] for line in lines)
    return render_template("cart.html", lines=lines, subtotal=subtotal, page_title="Your bag")


@app.post("/api/cart/add/<slug>")
def add_to_cart(slug):
    find_product(slug)
    cart_items = session.get("cart", {})
    cart_items[slug] = min(cart_items.get(slug, 0) + 1, 99)
    session["cart"] = cart_items
    return jsonify(count=sum(cart_items.values()), message="Added to your bag")


@app.post("/api/cart/update/<slug>")
def update_cart(slug):
    find_product(slug)
    cart_items = session.get("cart", {})
    quantity = int(request.json.get("quantity", 0)) if request.is_json else 0
    if quantity <= 0:
        cart_items.pop(slug, None)
    else:
        cart_items[slug] = min(quantity, 99)
    session["cart"] = cart_items
    return jsonify(count=sum(cart_items.values()))


@app.get("/wishlist")
def wishlist():
    saved = session.get("wishlist", [])
    items = [item for item in PRODUCTS if item["slug"] in saved]
    return render_template("wishlist.html", products=items, page_title="Your saved pieces")


@app.post("/api/wishlist/toggle/<slug>")
def toggle_wishlist(slug):
    find_product(slug)
    saved = session.get("wishlist", [])
    if slug in saved:
        saved.remove(slug)
        is_saved = False
    else:
        saved.append(slug)
        is_saved = True
    session["wishlist"] = saved
    return jsonify(saved=is_saved, count=len(saved), message="Saved to your wishlist" if is_saved else "Removed from your wishlist")


if __name__ == "__main__":
    app.run(debug=True)
