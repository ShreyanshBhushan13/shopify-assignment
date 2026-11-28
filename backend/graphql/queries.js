/**
 * Documented Shopify Admin GraphQL Queries (API Version: 2025-01)
 */

export const PRODUCTS_QUERY = `#graphql
  query GetProducts($first: Int!, $after: String, $query: String) {
    products(first: $first, after: $after, query: $query, sortKey: UPDATED_AT, reverse: true) {
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      edges {
        cursor
        node {
          id
          title
          descriptionHtml
          description
          handle
          status
          vendor
          productType
          tags
          updatedAt
          featuredMedia {
            ... on MediaImage {
              image {
                url
                altText
              }
            }
          }
          variants(first: 20) {
            edges {
              node {
                id
                title
                sku
                price
                compareAtPrice
                inventoryQuantity
                inventoryItem {
                  id
                  tracked
                  inventoryLevels(first: 5) {
                    edges {
                      node {
                        location {
                          id
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const PRODUCT_BY_ID_QUERY = `#graphql
  query GetProductById($id: ID!) {
    product(id: $id) {
      id
      title
      description
      status
      vendor
      productType
      tags
      updatedAt
      variants(first: 20) {
        edges {
          node {
            id
            title
            sku
            price
            compareAtPrice
            inventoryQuantity
            inventoryItem {
              id
              tracked
              inventoryLevels(first: 5) {
                edges {
                  node {
                    location {
                      id
                      name
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const LOCATIONS_QUERY = `#graphql
  query GetLocations($first: Int!) {
    locations(first: $first) {
      edges {
        node {
          id
          name
          isActive
          fulfillsOnlineOrders
        }
      }
    }
  }
`;

export const SHOP_EVENTS_QUERY = `#graphql
  query GetRecentEvents($first: Int!, $query: String) {
    events(first: $first, query: $query, sortKey: CREATED_AT, reverse: true) {
      edges {
        node {
          id
          action
          appTitle
          attributeToApp
          attributeToUser
          createdAt
          criticalAlert
          message
          ... on BasicEvent {
            subjectId
            subjectType
          }
        }
      }
    }
  }
`;
