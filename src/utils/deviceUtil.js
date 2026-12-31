// src/utils/extractAttribute.js

/**
 * Extracts the value of a named attribute from a device object.
 * Returns the string, boolean, or numeric state if present, otherwise 'Unknown'.
 * @param {Object} device - The device object containing attributes.
 * @param {string} attributeName - The name of the attribute to extract.
 * @returns {string|boolean|number} The attribute value or 'Unknown'.
 */
export function extractAttribute(device, attributeName) {
  if (!device || !device.attributes) return 'Unknown';
  const attribute = device.attributes.find(attr => attr.name === attributeName);
  if (!attribute) return 'Unknown';
  if (
    attribute.hasOwnProperty('stringState') &&
    attribute.stringState !== undefined &&
    attribute.stringState !== null &&
    attribute.stringState !== ''
  ) {
    return attribute.stringState;
  }
  if (
    attribute.hasOwnProperty('booleanState') &&
    attribute.booleanState !== undefined &&
    attribute.booleanState !== null
  ) {
    return attribute.booleanState;
  }
  if (
    attribute.hasOwnProperty('numericState') &&
    attribute.numericState !== undefined &&
    attribute.numericState !== null
  ) {
    return attribute.numericState;
  }
  return 'Unknown';
}

export function extractAttributeUpdated(device, attributeName) {
  if (!device || !device.attributes) return 'Unknown';
  const attribute = device.attributes.find(attr => attr.name === attributeName);
  if (!attribute) return 'Unknown';
  if (!attribute.updated) return 'Unknown';
  return attribute.updated;
}
