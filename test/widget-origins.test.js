import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWidgetOrigin,widgetFrameAncestors} from '../web/widget-drafts/origins.mjs';
test('normalize exact HTTPS origins',()=>{assert.equal(normalizeWidgetOrigin('https://SHOP.example.com:443/'),'https://shop.example.com');assert.equal(normalizeWidgetOrigin('https://shop.example.com:8443'),'https://shop.example.com:8443')});
test('reject unsafe or ambiguous origins',()=>{for(const x of ['http://shop.example.com','https://*.example.com','https://user@shop.example.com','https://shop.example.com/path','https://shop.example.com?','https://shop.example.com#','https://localhost','https://127.0.0.1','https://shop.example.com;','https://shop.example.com.','https://shop.example.com\\evil','https://shop.example.com\n',null])assert.equal(normalizeWidgetOrigin(x),null,String(x))});
test('frame policy fails closed and deduplicates',()=>{assert.equal(widgetFrameAncestors([]),"frame-ancestors 'none'");assert.equal(widgetFrameAncestors(['https://shop.example.com','*']),"frame-ancestors 'none'");assert.equal(widgetFrameAncestors(['https://shop.example.com','https://SHOP.example.com/']),'frame-ancestors https://shop.example.com')});

test('CSP delimiter and malformed DNS labels fail closed',()=>{for(const x of ['https://shop.example.com;','https://shop.example.com%3b','https://-shop.example.com','https://shop-.example.com','https://shop..example.com','https://shop_example.com']){assert.equal(normalizeWidgetOrigin(x),null,x);assert.equal(widgetFrameAncestors([x]),"frame-ancestors 'none'")}});
