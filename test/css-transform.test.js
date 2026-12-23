import { expect } from "chai";
import Taucharts from "../src/tau.charts";
import crosshair from "../plugins/crosshair";
import legend from "../plugins/legend";
import tooltip from "../plugins/tooltip";
import testUtils from "./utils/utils";

const LONG_NAME = "A category name that does not fit into the padding";

[0.5, 1, 2].forEach((scale) => {
  describe(`chart inside a container with scale(${scale})`, () => {
    let host;
    let chart;

    const data = [
      { name: LONG_NAME, count: 1 },
      { name: "B", count: 1 },
      { name: "C", count: 3 },
      { name: "D", count: 2 },
    ];

    const renderChart = (plugins) => {
      chart = new Taucharts.Chart({
        type: "scatterplot",
        x: "count",
        y: "name",
        data,
        guide: { padding: { l: 40, b: 40, r: 10, t: 10 } },
        settings: { layoutEngine: "NONE" },
        plugins,
      });
      chart.renderTo(host.firstChild);
    };

    const hover = (row) => {
      const dot = Array.from(chart.getSVG().querySelectorAll(".i-role-datum")).find((el) => el.__data__ === row);
      const rect = dot.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      testUtils.simulateEvent("mousemove", chart.getSVG(), x, y);
      return { x, y };
    };

    beforeEach(() => {
      host = document.createElement("div");
      host.style.cssText = `position: absolute; left: 30px; top: 20px; transform: scale(${scale}); transform-origin: top left`;
      host.innerHTML = '<div style="width: 600px; height: 400px"></div>';
      document.body.appendChild(host);
    });

    afterEach(() => {
      chart.destroy();
      host.remove();
    });

    it("should show the tooltip of the hovered point next to the cursor", () => {
      renderChart([tooltip()]);

      data.forEach((row) => {
        const cursor = hover(row);
        const tooltips = document.querySelectorAll(".tau-chart__tooltip");
        expect(tooltips.length).to.equal(1);
        expect(tooltips[0].textContent).to.contain(row.name);
        const rect = tooltips[0].getBoundingClientRect();
        // The tooltip flips to the other side of the cursor near the window edge.
        expect(Math.max(rect.left - cursor.x, cursor.x - rect.right)).to.be.at.most(40);
        expect(Math.max(rect.top - cursor.y, cursor.y - rect.bottom)).to.be.at.most(40);
      });
    });

    it("should find the hovered point when page styles stretch the svg", () => {
      renderChart([tooltip()]);
      chart.getSVG().style.width = "900px";
      chart.getSVG().style.height = "500px";

      data.forEach((row) => {
        hover(row);
        const tooltips = document.querySelectorAll(".tau-chart__tooltip");
        expect(tooltips.length).to.equal(1);
        expect(tooltips[0].textContent).to.contain(row.name);
      });
    });

    it("should keep an overflowing crosshair label at the edge of the chart", () => {
      renderChart([crosshair()]);
      hover(data[0]);

      const label = chart.getSVG().querySelector(".tau-crosshair__group.y .tau-crosshair__label");
      const left = label.getBoundingClientRect().left;
      expect(left).to.be.closeTo(chart.getSVG().getBoundingClientRect().left, 1);
    });
  });
});

describe("chart layout inside a scaled container", () => {
  const renderScaled = (scale, width, config, read) => {
    const host = document.createElement("div");
    host.style.cssText = `position: absolute; left: 30px; top: 20px; transform: scale(${scale}); transform-origin: top left`;
    host.innerHTML = `<div style="width: ${width}px; height: 400px"></div>`;
    document.body.appendChild(host);
    const chart = new Taucharts.Chart(config());
    chart.renderTo(host.firstChild);
    const result = read(host);
    chart.destroy();
    host.remove();
    return result;
  };

  const months = Array.from({ length: 12 }, (_, i) => ({ date: new Date(2016, i, 1), value: i }));
  const timeChart = () => ({ type: "line", x: "date", y: "value", data: months });
  const hasTimeOverflow = (host) => Boolean(host.querySelector(".x.axis.tau-chart__time-axis-overflow"));
  const getTickShifts = (host) =>
    Array.from(host.querySelectorAll(".x.axis .tick text")).map((text) => Number(text.getAttribute("dx")));

  it("should detect overflow of time axis labels", () => {
    expect(renderScaled(1, 500, timeChart, hasTimeOverflow)).to.equal(true);
    expect(renderScaled(0.5, 500, timeChart, hasTimeOverflow)).to.equal(true);
    expect(renderScaled(1, 1000, timeChart, hasTimeOverflow)).to.equal(false);
    expect(renderScaled(2, 1000, timeChart, hasTimeOverflow)).to.equal(false);
  });

  it("should shift the outer time axis labels inside the chart by the same distance", () => {
    const expected = renderScaled(1, 1000, timeChart, getTickShifts);
    expect(expected.some((dx) => dx !== 0)).to.equal(true);

    [0.5, 2].forEach((scale) => {
      renderScaled(scale, 1000, timeChart, getTickShifts).forEach((dx, i) => {
        expect(dx).to.be.closeTo(expected[i], 1);
      });
    });
  });

  it("should cut facet labels at the same length", () => {
    const facetName = "A facet name that is long enough to be cut in a chart of this width and even in a wider one";
    const facetChart = () => ({
      type: "scatterplot",
      x: "x",
      y: ["facet", "y"],
      data: [
        { x: 1, y: 1, facet: facetName },
        { x: 2, y: 2, facet: "B" },
      ],
    });
    const getFacetLabels = (host) =>
      Array.from(host.querySelectorAll(".facet-axis .tick text")).map((t) => t.textContent);

    const expected = renderScaled(1, 300, facetChart, getFacetLabels);
    expect(expected.some((text) => text.endsWith("..."))).to.equal(true);
    expect(renderScaled(0.5, 300, facetChart, getFacetLabels)).to.deep.equal(expected);
    expect(renderScaled(2, 300, facetChart, getFacetLabels)).to.deep.equal(expected);
  });

  // The widths fit a horizontal legend, half of them does not.
  Object.entries({ color: 110, size: 160 }).forEach(([dim, legendWidth]) => {
    it(`should keep the ${dim} legend horizontal`, () => {
      const style = document.createElement("style");
      style.textContent = `.tau-chart__legend__gradient-wrapper, .tau-chart__legend__size-wrapper { width: ${legendWidth}px }`;
      document.body.appendChild(style);
      const legendChart = () => ({
        type: "scatterplot",
        x: "x",
        y: "y",
        [dim]: "value",
        data: [
          { x: 1, y: 1, value: 1000 },
          { x: 2, y: 2, value: 4000 },
          { x: 3, y: 3, value: 7000 },
          { x: 4, y: 4, value: 9000 },
        ],
        plugins: [legend()],
      });
      const getLegend = (host) => {
        const svg = host.querySelector(dim === "color" ? ".tau-chart__legend__gradient" : ".tau-chart__legend__size");
        return {
          width: svg.getAttribute("width"),
          height: svg.getAttribute("height"),
          anchors: Array.from(svg.querySelectorAll("text")).map((t) => t.getAttribute("text-anchor")),
        };
      };

      const [half, normal, double] = [0.5, 1, 2].map((scale) => renderScaled(scale, 600, legendChart, getLegend));
      style.remove();

      expect(normal.width).to.equal(String(legendWidth));
      expect(normal.anchors).to.include("middle").and.not.include("start");
      expect(half).to.deep.equal(normal);
      expect(double).to.deep.equal(normal);
    });
  });
});
