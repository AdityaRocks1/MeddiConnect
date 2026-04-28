import React from "react";
import "./App.css";

function ProductCard({ name, price, inStock }) {
  return (
    <div className="card">
      <h2>{name}</h2>
      <p>Price: ₹{price}</p>
      <p>
        Status:{" "}
        <span className={inStock ? "in-stock" : "out-stock"}>
          {inStock ? "In Stock" : "Out of Stock"}
        </span>
      </p>
    </div>
  );
}
